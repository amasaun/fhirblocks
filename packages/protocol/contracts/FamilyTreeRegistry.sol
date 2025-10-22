// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "./libraries/DataStructures.sol";
import "./libraries/PaginationLib.sol";

/**
 * @title FamilyTreeRegistry
 * @notice Registry for family relationships and birth records
 * @dev Simplified family tree management without complex inheritance logic
 */
contract FamilyTreeRegistry is 
    OwnableUpgradeable, 
    PausableUpgradeable, 
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable 
{
    using DataStructures for *;
    
    /**
     * @notice Family member structure (optimized)
     */
    struct FamilyMember {
        address memberAddress;     // Member's address (slot 1 - 20 bytes)
        uint32 birthDate;         // Birth timestamp (slot 1 - 4 bytes)
        uint32 addedAt;           // When added (slot 1 - 4 bytes)
        uint8 relationshipType;   // Relationship enum (slot 1 - 1 byte)
        bool isDeceased;          // Death status (slot 1 - 1 byte)
        bool canInherit;          // Inheritance eligibility (slot 1 - 1 byte)
        bool isVerified;          // Relationship verified (slot 1 - 1 byte)
        
        bytes32 nameHash;         // Name hash (slot 2)
        bytes32 metadataHash;     // Metadata IPFS hash (slot 3)
        uint32 deceasedDate;      // Death date (slot 3 - 4 bytes after hash)
    }
    
    /**
     * @notice Relationship types
     */
    enum RelationshipType {
        Parent,
        Child,
        Spouse,
        Sibling,
        Grandparent,
        Grandchild,
        Other
    }
    
    /**
     * @notice Storage structures
     */
    mapping(address => FamilyMember[]) private _familyMembers;
    mapping(address => mapping(address => bool)) private _isFamily;
    mapping(address => mapping(address => RelationshipType)) private _relationshipTypes;
    mapping(address => uint256) private _familySize;
    
    /**
     * @notice Authorized birth/death certificate validators
     */
    mapping(address => bool) private _authorizedNotaries;
    
    /**
     * @notice Circuit breakers
     */
    uint256 public constant MAX_FAMILY_MEMBERS = 100;
    
    /**
     * @notice Events
     */
    event FamilyMemberAdded(
        address indexed familyHead,
        address indexed newMember,
        uint8 relationshipType,
        uint32 timestamp
    );
    
    event FamilyMemberRemoved(
        address indexed familyHead,
        address indexed removedMember,
        uint32 timestamp
    );
    
    event MemberDeceasedMarked(
        address indexed familyHead,
        address indexed deceased,
        uint32 deceasedDate
    );
    
    event RelationshipVerified(
        address indexed familyHead,
        address indexed member,
        address indexed verifier,
        uint32 timestamp
    );
    
    /**
     * @notice Modifiers
     */
    modifier onlyNotary() {
        require(_authorizedNotaries[msg.sender] || owner() == msg.sender, "Not authorized notary");
        _;
    }
    
    modifier enforceFamilyLimit() {
        require(_familySize[msg.sender] < MAX_FAMILY_MEMBERS, "Family size limit reached");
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
    }
    
    /**
     * @notice Add family member
     * @param _member Member address
     * @param _relationshipType Type of relationship
     * @param _birthDate Birth timestamp
     * @param _nameHash Hash of member's name
     * @param _canInherit Whether member can inherit
     */
    function addFamilyMember(
        address _member,
        RelationshipType _relationshipType,
        uint32 _birthDate,
        bytes32 _nameHash,
        bool _canInherit
    ) external whenNotPaused nonReentrant enforceFamilyLimit {
        require(_member != address(0), "Invalid member");
        require(_member != msg.sender, "Cannot add self");
        require(_birthDate <= block.timestamp, "Invalid birth date");
        require(!_isFamily[msg.sender][_member], "Already family member");
        
        FamilyMember memory newMember = FamilyMember({
            memberAddress: _member,
            birthDate: _birthDate,
            addedAt: uint32(block.timestamp),
            relationshipType: uint8(_relationshipType),
            isDeceased: false,
            canInherit: _canInherit,
            isVerified: false,
            nameHash: _nameHash,
            metadataHash: bytes32(0),
            deceasedDate: 0
        });
        
        _familyMembers[msg.sender].push(newMember);
        _isFamily[msg.sender][_member] = true;
        _isFamily[_member][msg.sender] = true; // Bidirectional
        _relationshipTypes[msg.sender][_member] = _relationshipType;
        _familySize[msg.sender]++;
        
        emit FamilyMemberAdded(
            msg.sender,
            _member,
            uint8(_relationshipType),
            uint32(block.timestamp)
        );
    }
    
    /**
     * @notice Remove family member
     * @param _member Member to remove
     */
    function removeFamilyMember(
        address _member
    ) external whenNotPaused nonReentrant {
        require(_isFamily[msg.sender][_member], "Not family member");
        
        FamilyMember[] storage members = _familyMembers[msg.sender];
        
        for (uint256 i = 0; i < members.length; i++) {
            if (members[i].memberAddress == _member) {
                // Move last element to deleted position
                if (i != members.length - 1) {
                    members[i] = members[members.length - 1];
                }
                members.pop();
                break;
            }
        }
        
        _isFamily[msg.sender][_member] = false;
        _isFamily[_member][msg.sender] = false;
        delete _relationshipTypes[msg.sender][_member];
        _familySize[msg.sender]--;
        
        emit FamilyMemberRemoved(msg.sender, _member, uint32(block.timestamp));
    }
    
    /**
     * @notice Mark family member as deceased (notary only)
     * @param _familyHead Family head address
     * @param _deceased Deceased member address
     * @param _deathDate Death timestamp
     */
    function markMemberDeceased(
        address _familyHead,
        address _deceased,
        uint32 _deathDate
    ) external onlyNotary whenNotPaused {
        require(_isFamily[_familyHead][_deceased], "Not family member");
        require(_deathDate <= block.timestamp, "Invalid death date");
        
        FamilyMember[] storage members = _familyMembers[_familyHead];
        
        for (uint256 i = 0; i < members.length; i++) {
            if (members[i].memberAddress == _deceased) {
                members[i].isDeceased = true;
                members[i].deceasedDate = _deathDate;
                
                emit MemberDeceasedMarked(_familyHead, _deceased, _deathDate);
                break;
            }
        }
    }
    
    /**
     * @notice Verify family relationship (notary only)
     * @param _familyHead Family head address
     * @param _member Member to verify
     */
    function verifyRelationship(
        address _familyHead,
        address _member
    ) external onlyNotary whenNotPaused {
        require(_isFamily[_familyHead][_member], "Not family member");
        
        FamilyMember[] storage members = _familyMembers[_familyHead];
        
        for (uint256 i = 0; i < members.length; i++) {
            if (members[i].memberAddress == _member) {
                members[i].isVerified = true;
                
                emit RelationshipVerified(
                    _familyHead,
                    _member,
                    msg.sender,
                    uint32(block.timestamp)
                );
                break;
            }
        }
    }
    
    /**
     * @notice Get family members with pagination
     * @param _familyHead Family head address
     * @param _offset Starting index
     * @param _limit Number of members to return
     * @return members Array of family members
     * @return hasMore Whether more members exist
     */
    function getFamilyMembers(
        address _familyHead,
        uint256 _offset,
        uint256 _limit
    ) external view returns (
        FamilyMember[] memory members,
        bool hasMore
    ) {
        FamilyMember[] memory allMembers = _familyMembers[_familyHead];
        
        if (allMembers.length == 0 || _offset >= allMembers.length) {
            return (new FamilyMember[](0), false);
        }
        
        uint256 end = _offset + _limit;
        if (end > allMembers.length) {
            end = allMembers.length;
        }
        
        members = new FamilyMember[](end - _offset);
        
        for (uint256 i = 0; i < members.length; i++) {
            members[i] = allMembers[_offset + i];
        }
        
        hasMore = end < allMembers.length;
        return (members, hasMore);
    }
    
    /**
     * @notice Get family members by relationship type
     * @param _familyHead Family head address
     * @param _relationshipType Type to filter by
     * @return members Filtered family members
     */
    function getFamilyMembersByType(
        address _familyHead,
        RelationshipType _relationshipType
    ) external view returns (FamilyMember[] memory members) {
        FamilyMember[] memory allMembers = _familyMembers[_familyHead];
        
        // Count matching members
        uint256 count = 0;
        for (uint256 i = 0; i < allMembers.length; i++) {
            if (allMembers[i].relationshipType == uint8(_relationshipType)) {
                count++;
            }
        }
        
        members = new FamilyMember[](count);
        uint256 index = 0;
        
        for (uint256 i = 0; i < allMembers.length && index < count; i++) {
            if (allMembers[i].relationshipType == uint8(_relationshipType)) {
                members[index++] = allMembers[i];
            }
        }
        
        return members;
    }
    
    /**
     * @notice Get eligible inheritors
     * @param _familyHead Family head address
     * @return inheritors Array of eligible inheritor addresses
     */
    function getEligibleInheritors(
        address _familyHead
    ) external view returns (address[] memory inheritors) {
        FamilyMember[] memory allMembers = _familyMembers[_familyHead];
        
        // Count eligible inheritors
        uint256 count = 0;
        for (uint256 i = 0; i < allMembers.length; i++) {
            if (allMembers[i].canInherit && !allMembers[i].isDeceased) {
                count++;
            }
        }
        
        inheritors = new address[](count);
        uint256 index = 0;
        
        for (uint256 i = 0; i < allMembers.length && index < count; i++) {
            if (allMembers[i].canInherit && !allMembers[i].isDeceased) {
                inheritors[index++] = allMembers[i].memberAddress;
            }
        }
        
        return inheritors;
    }
    
    /**
     * @notice Check if two addresses are family
     * @param _person1 First person
     * @param _person2 Second person
     * @return isRelated True if they are family
     */
    function isFamily(address _person1, address _person2) external view returns (bool) {
        return _isFamily[_person1][_person2];
    }
    
    /**
     * @notice Get relationship type between two people
     * @param _person1 First person
     * @param _person2 Second person
     * @return relationshipType Type of relationship
     */
    function getRelationshipType(
        address _person1,
        address _person2
    ) external view returns (RelationshipType) {
        return _relationshipTypes[_person1][_person2];
    }
    
    /**
     * @notice Get family size
     * @param _familyHead Family head address
     * @return size Number of family members
     */
    function getFamilySize(address _familyHead) external view returns (uint256) {
        return _familySize[_familyHead];
    }
    
    /**
     * @notice Get member birth date
     * @param _familyHead Family head address
     * @param _member Member address
     * @return birthDate Birth timestamp (0 if not found)
     */
    function getMemberBirthDate(
        address _familyHead,
        address _member
    ) external view returns (uint32 birthDate) {
        FamilyMember[] memory members = _familyMembers[_familyHead];
        
        for (uint256 i = 0; i < members.length; i++) {
            if (members[i].memberAddress == _member) {
                return members[i].birthDate;
            }
        }
        
        return 0;
    }
    
    /**
     * @notice Calculate age from birth date
     * @param _familyHead Family head address
     * @param _member Member address
     * @return age Age in years (0 if not found)
     */
    function getMemberAge(
        address _familyHead,
        address _member
    ) external view returns (uint256 age) {
        uint32 birthDate = this.getMemberBirthDate(_familyHead, _member);
        
        if (birthDate == 0 || birthDate > block.timestamp) {
            return 0;
        }
        
        return (block.timestamp - birthDate) / 365 days;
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
     * @notice Check if address is authorized notary
     * @param _notary Address to check
     * @return isAuthorized True if authorized
     */
    function isAuthorizedNotary(address _notary) external view returns (bool) {
        return _authorizedNotaries[_notary];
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