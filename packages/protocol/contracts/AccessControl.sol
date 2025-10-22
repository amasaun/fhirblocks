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
 * @title AccessControl
 * @notice Simplified and optimized access control for health records
 * @dev Uses indexed mappings for O(1) access verification
 */
contract AccessControl is 
    OwnableUpgradeable, 
    PausableUpgradeable, 
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable 
{
    using DataStructures for *;
    using GuardianLib for *;
    
    /**
     * @notice Grant lookup key structure
     */
    struct GrantKey {
        address grantor;
        address grantee;
        bytes32 cidHash;
    }
    
    /**
     * @notice Storage structures
     */
    mapping(bytes32 => DataStructures.Grant) private _grants; // grantId => Grant
    mapping(bytes32 => bool) private _grantExists; // grantId => exists
    
    // Indexed lookups for O(1) verification
    mapping(address => mapping(address => mapping(bytes32 => bytes32))) private _accessIndex; // patient => provider => cidHash => grantId
    mapping(address => bytes32[]) private _patientGrantIds; // patient => array of grantIds
    mapping(address => bytes32[]) private _providerGrantIds; // provider => array of grantIds
    
    /**
     * @notice Emergency access registry
     */
    mapping(address => bool) private _emergencyProviders;
    mapping(bytes32 => bool) private _emergencyAccessUsed; // cidHash => used
    
    /**
     * @notice Contract integrations
     */
    address public providerRegistryContract;
    address public guardianRegistryContract;
    
    /**
     * @notice Circuit breakers
     */
    uint256 public constant MAX_GRANTS_PER_ENTITY = 500;
    uint256 public constant MAX_DELEGATION_DEPTH = 3;
    uint256 public constant EMERGENCY_ACCESS_DURATION = 24 hours;
    
    /**
     * @notice Grant ID counter
     */
    uint256 private _grantIdCounter;
    
    /**
     * @notice Events
     */
    event AccessGranted(
        bytes32 indexed grantId,
        address indexed grantor,
        address indexed grantee,
        bytes32 cidHash,
        uint32 expiresAt
    );
    
    event AccessRevoked(
        bytes32 indexed grantId,
        address indexed revoker,
        uint32 timestamp
    );
    
    event EmergencyAccessGranted(
        address indexed provider,
        address indexed patient,
        bytes32 cidHash,
        uint32 timestamp
    );
    
    event BatchAccessGranted(
        address indexed grantor,
        address indexed grantee,
        uint256 count,
        uint32 timestamp
    );
    
    /**
     * @notice Modifiers
     */
    modifier onlyVerifiedProvider() {
        require(_isVerifiedProvider(msg.sender), "Not verified provider");
        _;
    }
    
    modifier enforceGrantLimit(address _entity) {
        uint256 currentGrants = _entity == msg.sender 
            ? _patientGrantIds[_entity].length 
            : _providerGrantIds[_entity].length;
        require(currentGrants < MAX_GRANTS_PER_ENTITY, "Grant limit reached");
        _;
    }
    
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }
    
    /**
     * @notice Initialize the contract
     * @param _providerRegistry Provider registry address
     * @param _guardianRegistry Guardian registry address
     */
    function initialize(
        address _providerRegistry,
        address _guardianRegistry
    ) public initializer {
        __Ownable_init(msg.sender);
        __Pausable_init();
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();
        
        providerRegistryContract = _providerRegistry;
        guardianRegistryContract = _guardianRegistry;
    }
    
    /**
     * @notice Grant access to a record (simplified)
     * @param _grantee Address receiving access
     * @param _cidHash Record CID hash
     * @param _duration Duration in seconds
     * @param _accessLevel Level of access
     */
    function grantAccess(
        address _grantee,
        bytes32 _cidHash,
        uint256 _duration,
        uint8 _accessLevel
    ) external whenNotPaused nonReentrant enforceGrantLimit(msg.sender) {
        require(_grantee != address(0) && _grantee != msg.sender, "Invalid grantee");
        require(DataStructures.isValidCidHash(_cidHash), "Invalid CID hash");
        require(_duration > 0 && _duration <= 365 days, "Invalid duration");
        require(_accessLevel <= uint8(DataStructures.AccessLevel.Full), "Invalid access level");
        
        // Generate unique grant ID
        bytes32 grantId = _generateGrantId(msg.sender, _grantee, _cidHash);
        
        // Check if grant already exists
        require(!_grantExists[grantId], "Grant already exists");
        
        // Create grant
        _grants[grantId] = DataStructures.Grant({
            grantee: _grantee,
            grantedAt: uint32(block.timestamp),
            expiresAt: uint32(block.timestamp + _duration),
            accessLevel: _accessLevel,
            isActive: true,
            isRevocable: true,
            isDelegatable: false,
            cidHash: _cidHash,
            reasonHash: bytes32(0)
        });
        
        // Update indexes
        _grantExists[grantId] = true;
        _accessIndex[msg.sender][_grantee][_cidHash] = grantId;
        _patientGrantIds[msg.sender].push(grantId);
        _providerGrantIds[_grantee].push(grantId);
        
        emit AccessGranted(
            grantId,
            msg.sender,
            _grantee,
            _cidHash,
            uint32(block.timestamp + _duration)
        );
    }
    
    /**
     * @notice Grant access to multiple records efficiently
     * @param _grantee Address receiving access
     * @param _cidHashes Array of record CID hashes
     * @param _duration Duration for all grants
     * @param _accessLevel Access level for all grants
     */
    function grantBatchAccess(
        address _grantee,
        bytes32[] calldata _cidHashes,
        uint256 _duration,
        uint8 _accessLevel
    ) external whenNotPaused nonReentrant {
        require(_cidHashes.length <= DataStructures.MAX_BATCH_SIZE, "Batch too large");
        require(_grantee != address(0) && _grantee != msg.sender, "Invalid grantee");
        require(_duration > 0 && _duration <= 365 days, "Invalid duration");
        
        uint256 currentPatientGrants = _patientGrantIds[msg.sender].length;
        require(
            currentPatientGrants + _cidHashes.length <= MAX_GRANTS_PER_ENTITY,
            "Would exceed grant limit"
        );
        
        uint32 expiresAt = uint32(block.timestamp + _duration);
        
        for (uint256 i = 0; i < _cidHashes.length; i++) {
            require(DataStructures.isValidCidHash(_cidHashes[i]), "Invalid CID hash");
            
            bytes32 grantId = _generateGrantId(msg.sender, _grantee, _cidHashes[i]);
            
            if (!_grantExists[grantId]) {
                _grants[grantId] = DataStructures.Grant({
                    grantee: _grantee,
                    grantedAt: uint32(block.timestamp),
                    expiresAt: expiresAt,
                    accessLevel: _accessLevel,
                    isActive: true,
                    isRevocable: true,
                    isDelegatable: false,
                    cidHash: _cidHashes[i],
                    reasonHash: bytes32(0)
                });
                
                _grantExists[grantId] = true;
                _accessIndex[msg.sender][_grantee][_cidHashes[i]] = grantId;
                _patientGrantIds[msg.sender].push(grantId);
                _providerGrantIds[_grantee].push(grantId);
            }
        }
        
        emit BatchAccessGranted(msg.sender, _grantee, _cidHashes.length, uint32(block.timestamp));
    }
    
    /**
     * @notice Revoke access grant
     * @param _grantee Address to revoke access from
     * @param _cidHash Record CID hash
     */
    function revokeAccess(
        address _grantee,
        bytes32 _cidHash
    ) external whenNotPaused nonReentrant {
        bytes32 grantId = _accessIndex[msg.sender][_grantee][_cidHash];
        require(grantId != bytes32(0), "Grant not found");
        
        DataStructures.Grant storage grant = _grants[grantId];
        require(grant.isActive, "Grant not active");
        require(grant.isRevocable, "Grant not revocable");
        
        grant.isActive = false;
        delete _accessIndex[msg.sender][_grantee][_cidHash];
        
        emit AccessRevoked(grantId, msg.sender, uint32(block.timestamp));
    }
    
    /**
     * @notice Verify access (O(1) lookup)
     * @param _viewer Address requesting access
     * @param _patient Patient address
     * @param _cidHash Record CID hash
     * @return hasAccess True if viewer has valid access
     */
    function verifyAccess(
        address _viewer,
        address _patient,
        bytes32 _cidHash
    ) external returns (bool hasAccess) {
        // Direct access check (O(1))
        bytes32 grantId = _accessIndex[_patient][_viewer][_cidHash];
        
        if (grantId != bytes32(0)) {
            DataStructures.Grant memory grant = _grants[grantId];
            if (grant.isActive && !DataStructures.isExpired(grant.expiresAt)) {
                return true;
            }
        }
        
        // Check guardian access
        if (GuardianLib.verifyGuardianExternal(guardianRegistryContract, _viewer, _patient)) {
            return true;
        }
        
        // Check emergency access
        if (_emergencyProviders[_viewer] && !_emergencyAccessUsed[_cidHash]) {
            return true;
        }
        
        return false;
    }
    
    /**
     * @notice Grant emergency access (for verified emergency providers)
     * @param _patient Patient address
     * @param _cidHash Record CID hash
     */
    function grantEmergencyAccess(
        address _patient,
        bytes32 _cidHash
    ) external whenNotPaused nonReentrant onlyVerifiedProvider {
        require(_emergencyProviders[msg.sender], "Not emergency provider");
        require(!_emergencyAccessUsed[_cidHash], "Emergency access already used");
        require(DataStructures.isValidCidHash(_cidHash), "Invalid CID hash");
        
        // Create temporary grant
        bytes32 grantId = _generateGrantId(_patient, msg.sender, _cidHash);
        
        _grants[grantId] = DataStructures.Grant({
            grantee: msg.sender,
            grantedAt: uint32(block.timestamp),
            expiresAt: uint32(block.timestamp + EMERGENCY_ACCESS_DURATION),
            accessLevel: uint8(DataStructures.AccessLevel.Emergency),
            isActive: true,
            isRevocable: false,
            isDelegatable: false,
            cidHash: _cidHash,
            reasonHash: DataStructures.stringToHash("Emergency Access")
        });
        
        _grantExists[grantId] = true;
        _accessIndex[_patient][msg.sender][_cidHash] = grantId;
        _emergencyAccessUsed[_cidHash] = true;
        
        emit EmergencyAccessGranted(msg.sender, _patient, _cidHash, uint32(block.timestamp));
    }
    
    /**
     * @notice Get paginated grants for a patient
     * @param _patient Patient address
     * @param _offset Starting index
     * @param _limit Number of grants to return
     * @return grants Array of grants
     * @return hasMore Whether more grants exist
     */
    function getPatientGrants(
        address _patient,
        uint256 _offset,
        uint256 _limit
    ) external view returns (
        DataStructures.Grant[] memory grants,
        bool hasMore
    ) {
        bytes32[] memory grantIds = _patientGrantIds[_patient];
        
        if (grantIds.length == 0 || _offset >= grantIds.length) {
            return (new DataStructures.Grant[](0), false);
        }
        
        uint256 end = _offset + _limit;
        if (end > grantIds.length) {
            end = grantIds.length;
        }
        if (_limit > DataStructures.DEFAULT_PAGE_SIZE) {
            end = _offset + DataStructures.DEFAULT_PAGE_SIZE;
        }
        
        grants = new DataStructures.Grant[](end - _offset);
        
        for (uint256 i = 0; i < grants.length; i++) {
            grants[i] = _grants[grantIds[_offset + i]];
        }
        
        hasMore = end < grantIds.length;
        return (grants, hasMore);
    }
    
    /**
     * @notice Get grant details
     * @param _grantor Grantor address
     * @param _grantee Grantee address
     * @param _cidHash Record CID hash
     * @return grant Grant details
     * @return exists Whether grant exists
     */
    function getGrant(
        address _grantor,
        address _grantee,
        bytes32 _cidHash
    ) external view returns (
        DataStructures.Grant memory grant,
        bool exists
    ) {
        bytes32 grantId = _accessIndex[_grantor][_grantee][_cidHash];
        
        if (grantId != bytes32(0) && _grantExists[grantId]) {
            grant = _grants[grantId];
            exists = true;
        }
        
        return (grant, exists);
    }
    
    /**
     * @notice Bulk revoke expired grants (gas optimization)
     * @param _maxToProcess Maximum grants to process
     * @return processed Number of grants processed
     */
    function cleanupExpiredGrants(uint256 _maxToProcess) external whenNotPaused returns (uint256 processed) {
        processed = 0;
        bytes32[] memory patientGrants = _patientGrantIds[msg.sender];
        
        for (uint256 i = 0; i < patientGrants.length && processed < _maxToProcess; i++) {
            DataStructures.Grant storage grant = _grants[patientGrants[i]];
            
            if (grant.isActive && DataStructures.isExpired(grant.expiresAt)) {
                grant.isActive = false;
                processed++;
            }
        }
        
        return processed;
    }
    
    /**
     * @notice Set emergency provider status
     * @param _provider Provider address
     * @param _isEmergency Whether provider has emergency access
     */
    function setEmergencyProvider(address _provider, bool _isEmergency) external onlyOwner {
        require(_isVerifiedProvider(_provider), "Not verified provider");
        _emergencyProviders[_provider] = _isEmergency;
    }
    
    /**
     * @notice Generate unique grant ID
     */
    function _generateGrantId(
        address _grantor,
        address _grantee,
        bytes32 _cidHash
    ) private pure returns (bytes32) {
        return keccak256(abi.encodePacked(_grantor, _grantee, _cidHash));
    }
    
    /**
     * @notice Check if address is verified provider
     */
    function _isVerifiedProvider(address _provider) private view returns (bool) {
        if (providerRegistryContract == address(0)) return false;
        
        (bool success, bytes memory data) = providerRegistryContract.staticcall(
            abi.encodeWithSignature("isVerifiedProvider(address)", _provider)
        );
        
        return success && data.length >= 32 && abi.decode(data, (bool));
    }
    
    /**
     * @notice Update contract addresses
     */
    function updateContracts(
        address _providerRegistry,
        address _guardianRegistry
    ) external onlyOwner {
        if (_providerRegistry != address(0)) providerRegistryContract = _providerRegistry;
        if (_guardianRegistry != address(0)) guardianRegistryContract = _guardianRegistry;
    }
    
    /**
     * @notice Pause/unpause operations
     */
    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }
    
    /**
     * @notice Authorize upgrade
     */
    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}
}