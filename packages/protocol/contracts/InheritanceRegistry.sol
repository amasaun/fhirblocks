// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "./libraries/DataStructures.sol";

/**
 * @title InheritanceRegistry
 * @notice Manages inheritance rules and record transfers upon death
 * @dev Simplified inheritance system focused on record ownership transfer
 */
contract InheritanceRegistry is 
    OwnableUpgradeable, 
    PausableUpgradeable, 
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable 
{
    using DataStructures for *;
    
    /**
     * @notice Inheritance rule structure (optimized)
     */
    struct InheritanceRule {
        address recordOwner;           // Original record owner (slot 1)
        address primaryInheritor;      // Primary inheritor (slot 2)
        uint32 createdAt;             // When rule created (slot 2 - 4 bytes)
        uint32 triggeredAt;           // When inheritance triggered (slot 2 - 4 bytes)  
        uint8 inheritanceType;        // Type of inheritance (slot 2 - 1 byte)
        bool isActive;                // Rule active status (slot 2 - 1 byte)
        bool isTriggered;             // Inheritance triggered (slot 2 - 1 byte)
        bool requiresValidation;      // Requires notary validation (slot 2 - 1 byte)
        
        bytes32 conditionsHash;       // Conditions IPFS hash (slot 3)
        bytes32 documentHash;         // Legal document hash (slot 4)
    }
    
    /**
     * @notice Inheritance execution record
     */
    struct InheritanceExecution {
        address deceased;
        address inheritor;
        string[] recordCids;
        uint32 executedAt;
        bytes32 validationHash;
    }
    
    /**
     * @notice Inheritance types
     */
    enum InheritanceType {
        Automatic,      // Triggers automatically on death
        Manual,         // Requires manual execution
        Conditional,    // Requires specific conditions
        Delayed         // Has waiting period
    }
    
    /**
     * @notice Storage structures
     */
    mapping(address => InheritanceRule) private _inheritanceRules;
    mapping(address => address[]) private _secondaryInheritors;
    mapping(address => mapping(address => bool)) private _hasInherited;
    mapping(address => InheritanceExecution[]) private _inheritanceHistory;
    mapping(bytes32 => bool) private _executedTransfers;
    
    /**
     * @notice Contract integrations
     */
    address public fhirRegistryContract;
    address public familyTreeRegistryContract;
    
    /**
     * @notice Authorized notaries
     */
    mapping(address => bool) private _authorizedNotaries;
    
    /**
     * @notice Circuit breakers
     */
    uint256 public constant MAX_SECONDARY_INHERITORS = 10;
    uint256 public constant INHERITANCE_DELAY_PERIOD = 30 days;
    
    /**
     * @notice Events
     */
    event InheritanceRuleSet(
        address indexed recordOwner,
        address indexed primaryInheritor,
        uint8 inheritanceType,
        uint32 timestamp
    );
    
    event InheritanceTriggered(
        address indexed deceased,
        address indexed inheritor,
        bytes32 indexed validationHash,
        uint32 timestamp
    );
    
    event RecordInheritanceExecuted(
        address indexed deceased,
        address indexed inheritor,
        uint256 recordCount,
        uint32 timestamp
    );
    
    event InheritanceValidated(
        address indexed deceased,
        address indexed validator,
        bytes32 documentHash,
        uint32 timestamp
    );
    
    /**
     * @notice Modifiers
     */
    modifier onlyNotary() {
        require(_authorizedNotaries[msg.sender] || owner() == msg.sender, "Not authorized notary");
        _;
    }
    
    modifier onlyIntegratedContract() {
        require(
            msg.sender == fhirRegistryContract ||
            msg.sender == familyTreeRegistryContract ||
            msg.sender == owner(),
            "Not authorized contract"
        );
        _;
    }
    
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }
    
    /**
     * @notice Initialize the contract
     * @param _fhirRegistry FHIR registry address
     * @param _familyTreeRegistry Family tree registry address
     */
    function initialize(
        address _fhirRegistry,
        address _familyTreeRegistry
    ) public initializer {
        __Ownable_init(msg.sender);
        __Pausable_init();
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();
        
        fhirRegistryContract = _fhirRegistry;
        familyTreeRegistryContract = _familyTreeRegistry;
    }
    
    /**
     * @notice Set inheritance rules
     * @param _primaryInheritor Primary inheritor address
     * @param _inheritors Array of secondary inheritors
     * @param _inheritanceType Type of inheritance
     * @param _conditionsHash IPFS hash of conditions document
     * @param _requiresValidation Whether notary validation required
     */
    function setInheritanceRules(
        address _primaryInheritor,
        address[] calldata _inheritors,
        InheritanceType _inheritanceType,
        bytes32 _conditionsHash,
        bool _requiresValidation
    ) external whenNotPaused nonReentrant {
        require(_primaryInheritor != address(0), "Invalid primary inheritor");
        require(_primaryInheritor != msg.sender, "Cannot inherit from self");
        require(_inheritors.length <= MAX_SECONDARY_INHERITORS, "Too many inheritors");
        
        // Validate secondary inheritors
        for (uint256 i = 0; i < _inheritors.length; i++) {
            require(_inheritors[i] != address(0), "Invalid secondary inheritor");
            require(_inheritors[i] != msg.sender, "Cannot inherit from self");
        }
        
        _inheritanceRules[msg.sender] = InheritanceRule({
            recordOwner: msg.sender,
            primaryInheritor: _primaryInheritor,
            createdAt: uint32(block.timestamp),
            triggeredAt: 0,
            inheritanceType: uint8(_inheritanceType),
            isActive: true,
            isTriggered: false,
            requiresValidation: _requiresValidation,
            conditionsHash: _conditionsHash,
            documentHash: bytes32(0)
        });
        
        // Update secondary inheritors
        delete _secondaryInheritors[msg.sender];
        for (uint256 i = 0; i < _inheritors.length; i++) {
            _secondaryInheritors[msg.sender].push(_inheritors[i]);
        }
        
        emit InheritanceRuleSet(
            msg.sender,
            _primaryInheritor,
            uint8(_inheritanceType),
            uint32(block.timestamp)
        );
    }
    
    /**
     * @notice Trigger inheritance (notary only for validation)
     * @param _deceased Deceased person's address
     * @param _deathCertificateHash Hash of death certificate
     */
    function triggerInheritance(
        address _deceased,
        bytes32 _deathCertificateHash
    ) external onlyNotary whenNotPaused {
        require(_deceased != address(0), "Invalid deceased address");
        
        InheritanceRule storage rule = _inheritanceRules[_deceased];
        require(rule.isActive, "No active inheritance rule");
        require(!rule.isTriggered, "Already triggered");
        
        rule.isTriggered = true;
        rule.triggeredAt = uint32(block.timestamp);
        rule.documentHash = _deathCertificateHash;
        
        emit InheritanceTriggered(
            _deceased,
            rule.primaryInheritor,
            _deathCertificateHash,
            uint32(block.timestamp)
        );
        
        // Auto-execute if automatic type and no additional validation required
        if (InheritanceType(rule.inheritanceType) == InheritanceType.Automatic &&
            !rule.requiresValidation) {
            _executeInheritance(_deceased, rule.primaryInheritor);
        }
    }
    
    /**
     * @notice Execute inheritance manually
     * @param _deceased Deceased person's address
     * @param _inheritor Inheritor address
     */
    function executeInheritance(
        address _deceased,
        address _inheritor
    ) external whenNotPaused nonReentrant {
        InheritanceRule storage rule = _inheritanceRules[_deceased];
        require(rule.isTriggered, "Inheritance not triggered");
        
        // Check authorization
        bool authorized = false;
        
        if (_inheritor == rule.primaryInheritor) {
            authorized = true;
        } else {
            // Check if secondary inheritor
            address[] memory secondaries = _secondaryInheritors[_deceased];
            for (uint256 i = 0; i < secondaries.length; i++) {
                if (secondaries[i] == _inheritor) {
                    authorized = true;
                    break;
                }
            }
        }
        
        require(authorized, "Not authorized inheritor");
        require(!_hasInherited[_deceased][_inheritor], "Already inherited");
        
        // Check delay period for delayed inheritance
        if (InheritanceType(rule.inheritanceType) == InheritanceType.Delayed) {
            require(
                block.timestamp >= rule.triggeredAt + INHERITANCE_DELAY_PERIOD,
                "Delay period not elapsed"
            );
        }
        
        _executeInheritance(_deceased, _inheritor);
    }
    
    /**
     * @notice Internal execution of inheritance
     * @param _deceased Deceased person's address
     * @param _inheritor Inheritor address
     */
    function _executeInheritance(
        address _deceased,
        address _inheritor
    ) private {
        require(!_hasInherited[_deceased][_inheritor], "Already inherited");
        
        _hasInherited[_deceased][_inheritor] = true;
        
        // Record execution
        string[] memory emptyCids;
        _inheritanceHistory[_deceased].push(InheritanceExecution({
            deceased: _deceased,
            inheritor: _inheritor,
            recordCids: emptyCids,
            executedAt: uint32(block.timestamp),
            validationHash: _inheritanceRules[_deceased].documentHash
        }));
        
        emit RecordInheritanceExecuted(
            _deceased,
            _inheritor,
            0, // Records will be transferred by FHIR registry
            uint32(block.timestamp)
        );
    }
    
    /**
     * @notice Validate inheritance conditions (notary only)
     * @param _deceased Deceased person's address
     * @param _validationHash Hash of validation documents
     */
    function validateInheritance(
        address _deceased,
        bytes32 _validationHash
    ) external onlyNotary whenNotPaused {
        InheritanceRule storage rule = _inheritanceRules[_deceased];
        require(rule.isTriggered, "Inheritance not triggered");
        require(rule.requiresValidation, "Validation not required");
        
        rule.documentHash = _validationHash;
        
        emit InheritanceValidated(
            _deceased,
            msg.sender,
            _validationHash,
            uint32(block.timestamp)
        );
        
        // Auto-execute primary inheritance after validation
        if (InheritanceType(rule.inheritanceType) == InheritanceType.Automatic) {
            _executeInheritance(_deceased, rule.primaryInheritor);
        }
    }
    
    /**
     * @notice Check if inheritance is ready for execution
     * @param _deceased Deceased person's address
     * @param _inheritor Inheritor address
     * @return isReady True if ready for execution
     * @return reason Reason if not ready
     */
    function isInheritanceReady(
        address _deceased,
        address _inheritor
    ) external view returns (bool isReady, string memory reason) {
        InheritanceRule memory rule = _inheritanceRules[_deceased];
        
        if (!rule.isActive) {
            return (false, "No active rule");
        }
        
        if (!rule.isTriggered) {
            return (false, "Not triggered");
        }
        
        if (_hasInherited[_deceased][_inheritor]) {
            return (false, "Already inherited");
        }
        
        if (rule.requiresValidation && rule.documentHash == bytes32(0)) {
            return (false, "Awaiting validation");
        }
        
        if (InheritanceType(rule.inheritanceType) == InheritanceType.Delayed &&
            block.timestamp < rule.triggeredAt + INHERITANCE_DELAY_PERIOD) {
            return (false, "Delay period not elapsed");
        }
        
        return (true, "Ready");
    }
    
    /**
     * @notice Get inheritance rule
     * @param _recordOwner Record owner address
     * @return rule Inheritance rule
     * @return secondaryInheritors Array of secondary inheritors
     */
    function getInheritanceRule(
        address _recordOwner
    ) external view returns (
        InheritanceRule memory rule,
        address[] memory secondaryInheritors
    ) {
        rule = _inheritanceRules[_recordOwner];
        secondaryInheritors = _secondaryInheritors[_recordOwner];
        return (rule, secondaryInheritors);
    }
    
    /**
     * @notice Check if address has inherited from deceased
     * @param _deceased Deceased person's address
     * @param _inheritor Potential inheritor address
     * @return hasInherited True if inheritance completed
     */
    function hasInheritedFrom(
        address _deceased,
        address _inheritor
    ) external view returns (bool) {
        return _hasInherited[_deceased][_inheritor];
    }
    
    /**
     * @notice Get inheritance history
     * @param _deceased Deceased person's address
     * @return history Array of inheritance executions
     */
    function getInheritanceHistory(
        address _deceased
    ) external view returns (InheritanceExecution[] memory) {
        return _inheritanceHistory[_deceased];
    }
    
    /**
     * @notice Get all potential inheritors
     * @param _recordOwner Record owner address
     * @return all All potential inheritors (primary + secondary)
     */
    function getAllInheritors(
        address _recordOwner
    ) external view returns (address[] memory all) {
        InheritanceRule memory rule = _inheritanceRules[_recordOwner];
        address[] memory secondary = _secondaryInheritors[_recordOwner];
        
        all = new address[](1 + secondary.length);
        all[0] = rule.primaryInheritor;
        
        for (uint256 i = 0; i < secondary.length; i++) {
            all[i + 1] = secondary[i];
        }
        
        return all;
    }
    
    /**
     * @notice Update inheritance rule status (contract integration)
     * @param _recordOwner Record owner address
     * @param _isActive New active status
     */
    function updateInheritanceStatus(
        address _recordOwner,
        bool _isActive
    ) external onlyIntegratedContract {
        _inheritanceRules[_recordOwner].isActive = _isActive;
    }
    
    /**
     * @notice Record inheritance execution details (contract integration)
     * @param _deceased Deceased address
     * @param _inheritor Inheritor address
     * @param _recordCids Array of inherited record CIDs
     */
    function recordInheritanceExecution(
        address _deceased,
        address _inheritor,
        string[] calldata _recordCids
    ) external onlyIntegratedContract {
        InheritanceExecution[] storage history = _inheritanceHistory[_deceased];
        
        // Update the latest execution with record details
        if (history.length > 0) {
            InheritanceExecution storage latest = history[history.length - 1];
            if (latest.inheritor == _inheritor && latest.recordCids.length == 0) {
                latest.recordCids = _recordCids;
            }
        }
    }
    
    /**
     * @notice Add authorized notary
     * @param _notary Notary address
     */
    function addAuthorizedNotary(address _notary) external onlyOwner {
        require(_notary != address(0), "Invalid notary");
        _authorizedNotaries[_notary] = true;
    }
    
    /**
     * @notice Remove authorized notary
     * @param _notary Notary address
     */
    function removeAuthorizedNotary(address _notary) external onlyOwner {
        _authorizedNotaries[_notary] = false;
    }
    
    /**
     * @notice Update contract addresses
     * @param _fhirRegistry New FHIR registry address
     * @param _familyTreeRegistry New family tree registry address
     */
    function updateContractAddresses(
        address _fhirRegistry,
        address _familyTreeRegistry
    ) external onlyOwner {
        if (_fhirRegistry != address(0)) fhirRegistryContract = _fhirRegistry;
        if (_familyTreeRegistry != address(0)) familyTreeRegistryContract = _familyTreeRegistry;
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