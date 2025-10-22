// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "./libraries/DataStructures.sol";
import "./libraries/PaginationLib.sol";
import "./libraries/GuardianLib.sol";

/**
 * @title FHIRBlocksRegistry
 * @notice Optimized registry for patient health record pointers stored on IPFS
 * @dev Uses libraries for reduced complexity and gas optimization
 * Security: No PHI stored, only IPFS CID hashes and metadata
 */
contract FHIRBlocksRegistry is 
    OwnableUpgradeable, 
    PausableUpgradeable, 
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable 
{
    using DataStructures for *;
    using PaginationLib for *;
    using GuardianLib for *;
    
    /**
     * @notice Patient record storage (optimized)
     */
    struct PatientStorage {
        uint256 totalRecords;
        uint256 activeRecords;
        mapping(bytes32 => uint256) cidHashToIndex;  // O(1) lookup
        mapping(uint256 => DataStructures.RecordMetadata) records;
    }
    
    /**
     * @notice Main storage mappings
     */
    mapping(address => PatientStorage) private _patients;
    mapping(bytes32 => address) private _cidHashToOwner;
    mapping(bytes32 => address[]) private _cidHashToInheritors;
    
    /**
     * @notice Contract integrations
     */
    address public guardianRegistryContract;
    
    /**
     * @notice Circuit breaker limits
     */
    uint256 public constant MAX_RECORDS_PER_PATIENT = 1000;
    uint256 public constant MAX_BATCH_SIZE = 20;
    uint256 public constant DEFAULT_PAGE_SIZE = 100;
    
    /**
     * @notice Events
     */
    event RecordAdded(
        address indexed patient,
        bytes32 indexed cidHash,
        uint8 recordType,
        uint32 timestamp,
        uint32 version
    );
    
    event RecordUpdated(
        address indexed patient,
        bytes32 indexed oldCidHash,
        bytes32 indexed newCidHash,
        uint32 version
    );
    
    event RecordDeactivated(
        address indexed patient,
        bytes32 indexed cidHash,
        uint32 timestamp
    );
    
    event BatchRecordsAdded(
        address indexed patient,
        uint256 count,
        uint32 timestamp
    );
    
    /**
     * @notice Modifiers
     */
    modifier enforceRecordLimit() {
        require(
            _patients[msg.sender].totalRecords < MAX_RECORDS_PER_PATIENT,
            "Record limit reached"
        );
        _;
    }
    
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }
    
    /**
     * @notice Initialize the contract
     * @param _guardianRegistry Address of GuardianRegistry contract
     */
    function initialize(address _guardianRegistry) public initializer {
        __Ownable_init(msg.sender);
        __Pausable_init();
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();
        guardianRegistryContract = _guardianRegistry;
    }
    
    /**
     * @notice Add a new health record pointer (optimized)
     * @param _cidHash IPFS CID hash (use keccak256 of CID)
     * @param _dataHash Hash of the encrypted data
     * @param _recordType Type of medical record
     */
    function addRecord(
        bytes32 _cidHash,
        bytes32 _dataHash,
        uint8 _recordType
    ) external whenNotPaused nonReentrant enforceRecordLimit {
        require(DataStructures.isValidCidHash(_cidHash), "Invalid CID hash");
        require(_recordType <= uint8(DataStructures.RecordType.Other), "Invalid record type");
        require(_patients[msg.sender].cidHashToIndex[_cidHash] == 0, "CID already exists");
        
        PatientStorage storage patient = _patients[msg.sender];
        uint256 newIndex = patient.totalRecords + 1; // 1-indexed to distinguish from default 0
        
        DataStructures.RecordMetadata memory newRecord = DataStructures.RecordMetadata({
            cidHash: _cidHash,
            dataHash: _dataHash,
            timestamp: uint32(block.timestamp),
            recordType: _recordType,
            isActive: true,
            version: 1
        });
        
        patient.records[newIndex] = newRecord;
        patient.cidHashToIndex[_cidHash] = newIndex;
        patient.totalRecords++;
        patient.activeRecords++;
        
        _cidHashToOwner[_cidHash] = msg.sender;
        
        emit RecordAdded(msg.sender, _cidHash, _recordType, uint32(block.timestamp), 1);
    }
    
    /**
     * @notice Add multiple records efficiently
     * @param _cidHashes Array of IPFS CID hashes
     * @param _dataHashes Array of data hashes
     * @param _recordTypes Array of record types
     */
    function addRecordBatch(
        bytes32[] calldata _cidHashes,
        bytes32[] calldata _dataHashes,
        uint8[] calldata _recordTypes
    ) external whenNotPaused nonReentrant {
        require(
            _cidHashes.length == _dataHashes.length && 
            _cidHashes.length == _recordTypes.length,
            "Array length mismatch"
        );
        require(_cidHashes.length <= MAX_BATCH_SIZE, "Batch too large");
        
        PatientStorage storage patient = _patients[msg.sender];
        require(
            patient.totalRecords + _cidHashes.length <= MAX_RECORDS_PER_PATIENT,
            "Would exceed record limit"
        );
        
        for (uint256 i = 0; i < _cidHashes.length; i++) {
            require(DataStructures.isValidCidHash(_cidHashes[i]), "Invalid CID hash");
            require(_recordTypes[i] <= uint8(DataStructures.RecordType.Other), "Invalid type");
            require(patient.cidHashToIndex[_cidHashes[i]] == 0, "Duplicate CID");
            
            uint256 newIndex = patient.totalRecords + 1 + i;
            
            patient.records[newIndex] = DataStructures.RecordMetadata({
                cidHash: _cidHashes[i],
                dataHash: _dataHashes[i],
                timestamp: uint32(block.timestamp),
                recordType: _recordTypes[i],
                isActive: true,
                version: 1
            });
            
            patient.cidHashToIndex[_cidHashes[i]] = newIndex;
            _cidHashToOwner[_cidHashes[i]] = msg.sender;
        }
        
        patient.totalRecords += _cidHashes.length;
        patient.activeRecords += _cidHashes.length;
        
        emit BatchRecordsAdded(msg.sender, _cidHashes.length, uint32(block.timestamp));
    }
    
    /**
     * @notice Update an existing record (creates new version)
     * @param _oldCidHash CID hash of record to update
     * @param _newCidHash New IPFS CID hash
     * @param _dataHash New data hash
     */
    function updateRecord(
        bytes32 _oldCidHash,
        bytes32 _newCidHash,
        bytes32 _dataHash
    ) external whenNotPaused nonReentrant enforceRecordLimit {
        require(_cidHashToOwner[_oldCidHash] == msg.sender, "Not record owner");
        require(DataStructures.isValidCidHash(_newCidHash), "Invalid new CID hash");
        
        PatientStorage storage patient = _patients[msg.sender];
        uint256 oldIndex = patient.cidHashToIndex[_oldCidHash];
        require(oldIndex > 0, "Record not found");
        
        DataStructures.RecordMetadata storage oldRecord = patient.records[oldIndex];
        require(oldRecord.isActive, "Record not active");
        
        // Deactivate old record
        oldRecord.isActive = false;
        patient.activeRecords--;
        
        // Add new version
        uint256 newIndex = patient.totalRecords + 1;
        
        patient.records[newIndex] = DataStructures.RecordMetadata({
            cidHash: _newCidHash,
            dataHash: _dataHash,
            timestamp: uint32(block.timestamp),
            recordType: oldRecord.recordType,
            isActive: true,
            version: oldRecord.version + 1
        });
        
        patient.cidHashToIndex[_newCidHash] = newIndex;
        patient.totalRecords++;
        patient.activeRecords++;
        
        _cidHashToOwner[_newCidHash] = msg.sender;
        
        emit RecordUpdated(msg.sender, _oldCidHash, _newCidHash, oldRecord.version + 1);
    }
    
    /**
     * @notice Deactivate a record (soft delete)
     * @param _cidHash CID hash to deactivate
     */
    function deactivateRecord(bytes32 _cidHash) external whenNotPaused nonReentrant {
        require(_cidHashToOwner[_cidHash] == msg.sender, "Not record owner");
        
        PatientStorage storage patient = _patients[msg.sender];
        uint256 index = patient.cidHashToIndex[_cidHash];
        require(index > 0, "Record not found");
        
        DataStructures.RecordMetadata storage record = patient.records[index];
        require(record.isActive, "Already inactive");
        
        record.isActive = false;
        patient.activeRecords--;
        
        emit RecordDeactivated(msg.sender, _cidHash, uint32(block.timestamp));
    }
    
    /**
     * @notice Get paginated records for a patient
     * @param _patient Patient address
     * @param _offset Starting index
     * @param _limit Number of records to return
     * @param _activeOnly Return only active records
     * @return records Array of record metadata
     * @return hasMore Whether more records exist
     */
    function getRecords(
        address _patient,
        uint256 _offset,
        uint256 _limit,
        bool _activeOnly
    ) external view returns (
        DataStructures.RecordMetadata[] memory records,
        bool hasMore
    ) {
        PatientStorage storage patient = _patients[_patient];
        uint256 totalCount = _activeOnly ? patient.activeRecords : patient.totalRecords;
        
        if (totalCount == 0 || _offset >= totalCount) {
            return (new DataStructures.RecordMetadata[](0), false);
        }
        
        uint256 returnCount = _limit;
        if (_offset + _limit > totalCount) {
            returnCount = totalCount - _offset;
        }
        if (returnCount > DEFAULT_PAGE_SIZE) {
            returnCount = DEFAULT_PAGE_SIZE;
        }
        
        records = new DataStructures.RecordMetadata[](returnCount);
        uint256 currentIndex = 0;
        uint256 skipped = 0;
        
        for (uint256 i = 1; i <= patient.totalRecords && currentIndex < returnCount; i++) {
            DataStructures.RecordMetadata memory record = patient.records[i];
            
            if (!_activeOnly || record.isActive) {
                if (skipped >= _offset) {
                    records[currentIndex] = record;
                    currentIndex++;
                } else {
                    skipped++;
                }
            }
        }
        
        // Resize array if needed
        if (currentIndex < returnCount) {
            assembly {
                mstore(records, currentIndex)
            }
        }
        
        hasMore = (_offset + currentIndex) < totalCount;
        return (records, hasMore);
    }
    
    /**
     * @notice Get records by type with pagination
     * @param _patient Patient address
     * @param _recordType Type to filter by
     * @param _offset Starting index
     * @param _limit Number of records to return
     * @return records Filtered records
     * @return hasMore Whether more records exist
     */
    function getRecordsByType(
        address _patient,
        uint8 _recordType,
        uint256 _offset,
        uint256 _limit
    ) external view returns (
        DataStructures.RecordMetadata[] memory records,
        bool hasMore
    ) {
        require(_recordType <= uint8(DataStructures.RecordType.Other), "Invalid type");
        
        PatientStorage storage patient = _patients[_patient];
        
        // First, collect all records into memory
        DataStructures.RecordMetadata[] memory allRecords = new DataStructures.RecordMetadata[](patient.totalRecords);
        uint256 count = 0;
        
        for (uint256 i = 1; i <= patient.totalRecords; i++) {
            if (patient.records[i].cidHash != bytes32(0)) {
                allRecords[count] = patient.records[i];
                count++;
            }
        }
        
        // Resize array
        assembly {
            mstore(allRecords, count)
        }
        
        // Use library for filtering and pagination
        return PaginationLib.filterRecordsByType(allRecords, _recordType, _offset, _limit);
    }
    
    /**
     * @notice Get record by CID hash (O(1) lookup)
     * @param _patient Patient address
     * @param _cidHash CID hash to lookup
     * @return record Record metadata
     * @return found Whether record was found
     */
    function getRecordByCidHash(
        address _patient,
        bytes32 _cidHash
    ) external view returns (
        DataStructures.RecordMetadata memory record,
        bool found
    ) {
        PatientStorage storage patient = _patients[_patient];
        uint256 index = patient.cidHashToIndex[_cidHash];
        
        if (index > 0) {
            record = patient.records[index];
            found = true;
        }
        
        return (record, found);
    }
    
    /**
     * @notice Get patient statistics
     * @param _patient Patient address
     * @return totalRecords Total number of records
     * @return activeRecords Number of active records
     */
    function getPatientStats(address _patient) external view returns (
        uint256 totalRecords,
        uint256 activeRecords
    ) {
        PatientStorage storage patient = _patients[_patient];
        return (patient.totalRecords, patient.activeRecords);
    }
    
    /**
     * @notice Get CID hash owner
     * @param _cidHash IPFS CID hash
     * @return owner Owner address
     */
    function getOwner(bytes32 _cidHash) external view returns (address owner) {
        return _cidHashToOwner[_cidHash];
    }
    
    /**
     * @notice Add record as guardian (simplified)
     * @param _ward Address of the ward
     * @param _cidHash IPFS CID hash
     * @param _dataHash Hash of encrypted data
     * @param _recordType Type of record
     */
    function addRecordAsGuardian(
        address _ward,
        bytes32 _cidHash,
        bytes32 _dataHash,
        uint8 _recordType
    ) external whenNotPaused nonReentrant {
        require(
            GuardianLib.verifyGuardianExternal(guardianRegistryContract, msg.sender, _ward),
            "Not an active guardian"
        );
        
        PatientStorage storage patient = _patients[_ward];
        require(patient.totalRecords < MAX_RECORDS_PER_PATIENT, "Record limit reached");
        require(DataStructures.isValidCidHash(_cidHash), "Invalid CID hash");
        require(patient.cidHashToIndex[_cidHash] == 0, "CID already exists");
        
        uint256 newIndex = patient.totalRecords + 1;
        
        patient.records[newIndex] = DataStructures.RecordMetadata({
            cidHash: _cidHash,
            dataHash: _dataHash,
            timestamp: uint32(block.timestamp),
            recordType: _recordType,
            isActive: true,
            version: 1
        });
        
        patient.cidHashToIndex[_cidHash] = newIndex;
        patient.totalRecords++;
        patient.activeRecords++;
        
        _cidHashToOwner[_cidHash] = _ward;
        
        emit RecordAdded(_ward, _cidHash, _recordType, uint32(block.timestamp), 1);
    }
    
    /**
     * @notice Update guardian registry address
     * @param _newRegistry New registry address
     */
    function updateGuardianRegistry(address _newRegistry) external onlyOwner {
        guardianRegistryContract = _newRegistry;
    }
    
    /**
     * @notice Pause contract operations
     */
    function pause() external onlyOwner {
        _pause();
    }
    
    /**
     * @notice Unpause contract operations
     */
    function unpause() external onlyOwner {
        _unpause();
    }
    
    /**
     * @notice Authorize contract upgrade
     * @param newImplementation Address of new implementation
     */
    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}
}