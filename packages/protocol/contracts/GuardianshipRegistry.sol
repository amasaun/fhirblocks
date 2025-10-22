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
 * @title GuardianshipRegistry
 * @notice Simplified registry for guardian-ward relationships
 * @dev Focused only on guardianship management
 */
contract GuardianshipRegistry is 
    OwnableUpgradeable, 
    PausableUpgradeable, 
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable 
{
    using DataStructures for *;
    using GuardianLib for *;
    
    /**
     * @notice Storage structures
     */
    mapping(address => DataStructures.GuardianRelation[]) private _wardRelations;
    mapping(address => address[]) private _guardianWards;
    mapping(address => mapping(address => bool)) private _activeRelationships;
    mapping(address => bool) private _hasReachedMajority;
    mapping(address => uint256) private _majorityReachedAt;
    
    /**
     * @notice Age settings
     */
    uint256 public ageOfMajority; // 18 years (set in initializer)
    
    /**
     * @notice Events
     */
    event GuardianshipEstablished(
        address indexed guardian,
        address indexed ward,
        uint8 guardianType,
        uint32 timestamp
    );
    
    event GuardianshipRevoked(
        address indexed guardian,
        address indexed ward,
        address indexed revoker,
        uint32 timestamp
    );
    
    event MajorityReached(
        address indexed ward,
        address indexed previousGuardian,
        uint32 timestamp
    );
    
    /**
     * @notice Modifiers
     */
    modifier onlyGuardian(address _ward) {
        require(isActiveGuardian(msg.sender, _ward), "Not an active guardian");
        _;
    }
    
    modifier onlyAuthorized(address _ward) {
        require(
            msg.sender == _ward || 
            isActiveGuardian(msg.sender, _ward) || 
            msg.sender == owner(),
            "Not authorized"
        );
        _;
    }
    
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }
    
    /**
     * @notice Initialize the contract
     */
    function initialize() public initializer {
        __Ownable_init(msg.sender);
        __Pausable_init();
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();
        
        ageOfMajority = 18 * 365 days; // 18 years
    }
    
    /**
     * @notice Establish guardianship relationship
     * @param _ward Ward address
     * @param _guardianType Type of guardianship
     * @param _duration Duration in seconds (0 for permanent)
     * @param _permissions Bit-packed permissions
     */
    function establishGuardianship(
        address _ward,
        DataStructures.GuardianType _guardianType,
        uint256 _duration,
        uint8 _permissions
    ) external whenNotPaused nonReentrant {
        // Validate parameters
        (bool isValid, string memory error) = GuardianLib.validateRelationshipParams(
            msg.sender,
            _ward,
            _guardianType,
            _duration
        );
        require(isValid, error);
        
        // Check if parent trying to establish guardianship after majority
        require(
            !_hasReachedMajority[_ward] || _guardianType != DataStructures.GuardianType.Parent,
            "Ward has reached majority"
        );
        
        // Check for existing active relationship
        require(!_activeRelationships[msg.sender][_ward], "Active relationship exists");
        
        // Create relationship using library
        (bool canManage, bool canGrant, bool canInherit) = DataStructures.unpackPermissions(_permissions);
        
        DataStructures.GuardianRelation memory newRelation = GuardianLib.createRelationship(
            msg.sender,
            _ward,
            _guardianType,
            _duration,
            canManage,
            canGrant,
            canInherit
        );
        
        // Store relationship
        _wardRelations[_ward].push(newRelation);
        _guardianWards[msg.sender].push(_ward);
        _activeRelationships[msg.sender][_ward] = true;
        
        emit GuardianshipEstablished(
            msg.sender,
            _ward,
            uint8(_guardianType),
            uint32(block.timestamp)
        );
    }
    
    /**
     * @notice Revoke guardianship
     * @param _ward Ward address
     * @param _guardianIndex Index of guardian relationship
     */
    function revokeGuardianship(
        address _ward,
        uint256 _guardianIndex
    ) external whenNotPaused nonReentrant {
        require(_guardianIndex < _wardRelations[_ward].length, "Invalid index");
        
        DataStructures.GuardianRelation storage relation = _wardRelations[_ward][_guardianIndex];
        require(relation.isActive, "Already inactive");
        
        // Check authorization
        require(
            msg.sender == relation.guardian ||
            msg.sender == _ward ||
            msg.sender == owner(),
            "Not authorized"
        );
        
        relation.isActive = false;
        _activeRelationships[relation.guardian][_ward] = false;
        
        emit GuardianshipRevoked(
            relation.guardian,
            _ward,
            msg.sender,
            uint32(block.timestamp)
        );
    }
    
    /**
     * @notice Trigger age of majority transition
     * @param _ward Ward who reached majority
     */
    function triggerMajorityTransition(address _ward) external whenNotPaused {
        require(!_hasReachedMajority[_ward], "Already reached majority");
        
        _hasReachedMajority[_ward] = true;
        _majorityReachedAt[_ward] = block.timestamp;
        
        // Deactivate parent guardianships
        DataStructures.GuardianRelation[] storage relations = _wardRelations[_ward];
        
        for (uint256 i = 0; i < relations.length; i++) {
            if (relations[i].guardianType == uint8(DataStructures.GuardianType.Parent) && 
                relations[i].isActive) {
                
                relations[i].isActive = false;
                _activeRelationships[relations[i].guardian][_ward] = false;
                
                emit MajorityReached(_ward, relations[i].guardian, uint32(block.timestamp));
            }
        }
    }
    
    /**
     * @notice Check if guardian is active for ward
     * @param _guardian Guardian address
     * @param _ward Ward address
     * @return isActive True if active guardianship exists
     */
    function isActiveGuardian(
        address _guardian,
        address _ward
    ) public view returns (bool) {
        if (!_activeRelationships[_guardian][_ward]) {
            return false;
        }
        
        DataStructures.GuardianRelation[] memory relations = _wardRelations[_ward];
        
        for (uint256 i = 0; i < relations.length; i++) {
            if (relations[i].guardian == _guardian && 
                GuardianLib.isActiveRelationship(relations[i])) {
                return true;
            }
        }
        
        return false;
    }
    
    /**
     * @notice Check guardian permissions
     * @param _guardian Guardian address
     * @param _ward Ward address
     * @param _permissionType Permission type (0: manage, 1: grant, 2: inherit)
     * @return hasPermission True if permission exists
     */
    function hasGuardianPermission(
        address _guardian,
        address _ward,
        uint8 _permissionType
    ) external view returns (bool) {
        DataStructures.GuardianRelation[] memory relations = _wardRelations[_ward];
        
        for (uint256 i = 0; i < relations.length; i++) {
            if (relations[i].guardian == _guardian && 
                GuardianLib.isActiveRelationship(relations[i]) &&
                GuardianLib.hasPermission(relations[i], _permissionType)) {
                return true;
            }
        }
        
        return false;
    }
    
    /**
     * @notice Get guardian relationships for ward
     * @param _ward Ward address
     * @param _offset Pagination offset
     * @param _limit Pagination limit
     * @return relations Guardian relationships
     * @return hasMore Whether more exist
     */
    function getGuardianRelationships(
        address _ward,
        uint256 _offset,
        uint256 _limit
    ) external view returns (
        DataStructures.GuardianRelation[] memory relations,
        bool hasMore
    ) {
        DataStructures.GuardianRelation[] memory allRelations = _wardRelations[_ward];
        
        if (allRelations.length == 0 || _offset >= allRelations.length) {
            return (new DataStructures.GuardianRelation[](0), false);
        }
        
        uint256 end = _offset + _limit;
        if (end > allRelations.length) {
            end = allRelations.length;
        }
        
        relations = new DataStructures.GuardianRelation[](end - _offset);
        
        for (uint256 i = 0; i < relations.length; i++) {
            relations[i] = allRelations[_offset + i];
        }
        
        hasMore = end < allRelations.length;
        return (relations, hasMore);
    }
    
    /**
     * @notice Get wards for guardian
     * @param _guardian Guardian address
     * @return wards Array of ward addresses
     */
    function getWards(address _guardian) external view returns (address[] memory) {
        return _guardianWards[_guardian];
    }
    
    /**
     * @notice Check if ward has reached majority
     * @param _ward Ward address
     * @return hasReached True if reached majority
     */
    function hasReachedMajority(address _ward) external view returns (bool) {
        return _hasReachedMajority[_ward];
    }
    
    /**
     * @notice Get active guardian count for ward
     * @param _ward Ward address
     * @return count Number of active guardians
     */
    function getActiveGuardianCount(address _ward) external view returns (uint256) {
        return GuardianLib.countActiveRelationships(_wardRelations[_ward], address(0));
    }
    
    /**
     * @notice Emergency guardian check
     * @param _ward Ward address
     * @return hasEmergency True if emergency guardian exists
     * @return guardian Emergency guardian address
     */
    function getEmergencyGuardian(address _ward) external view returns (
        bool hasEmergency,
        address guardian
    ) {
        return GuardianLib.hasEmergencyGuardian(_wardRelations[_ward]);
    }
    
    /**
     * @notice Set age of majority
     * @param _newAge New age in seconds
     */
    function setAgeOfMajority(uint256 _newAge) external onlyOwner {
        require(_newAge > 0, "Invalid age");
        ageOfMajority = _newAge;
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