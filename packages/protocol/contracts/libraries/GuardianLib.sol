// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./DataStructures.sol";

/**
 * @title GuardianLib
 * @notice Library for guardian verification and permission management
 * @dev Consolidates guardian logic used across multiple contracts
 */
library GuardianLib {
    using DataStructures for *;
    
    /**
     * @notice Events for guardian operations
     */
    event GuardianVerificationPerformed(
        address indexed guardian,
        address indexed ward,
        bool isValid,
        uint256 timestamp
    );
    
    /**
     * @notice Check if guardian relationship is active
     * @param _relation Guardian relationship to check
     * @return isActive True if relationship is active and not expired
     */
    function isActiveRelationship(
        DataStructures.GuardianRelation memory _relation
    ) internal view returns (bool) {
        return _relation.isActive && 
               !DataStructures.isExpired(_relation.expiresAt);
    }
    
    /**
     * @notice Verify guardian has specific permission
     * @param _relation Guardian relationship
     * @param _permissionType Type of permission (0: manage, 1: grant, 2: inherit)
     * @return hasPermission True if guardian has permission
     */
    function hasPermission(
        DataStructures.GuardianRelation memory _relation,
        uint8 _permissionType
    ) internal pure returns (bool) {
        if (!_relation.isActive) return false;
        
        if (_permissionType == 0) return (_relation.permissions & 1) != 0; // canManage
        if (_permissionType == 1) return (_relation.permissions & 2) != 0; // canGrant
        if (_permissionType == 2) return (_relation.permissions & 4) != 0; // canInherit
        
        return false;
    }
    
    /**
     * @notice Check guardian permission for record management
     * @param _relation Guardian relationship
     * @return canManage True if can manage records
     */
    function canManageRecords(
        DataStructures.GuardianRelation memory _relation
    ) internal view returns (bool) {
        return isActiveRelationship(_relation) && hasPermission(_relation, 0);
    }
    
    /**
     * @notice Check guardian permission for access granting
     * @param _relation Guardian relationship
     * @return canGrant True if can grant access
     */
    function canGrantAccess(
        DataStructures.GuardianRelation memory _relation
    ) internal view returns (bool) {
        return isActiveRelationship(_relation) && hasPermission(_relation, 1);
    }
    
    /**
     * @notice Check guardian permission for inheritance
     * @param _relation Guardian relationship
     * @return canInherit True if can inherit records
     */
    function canInheritRecords(
        DataStructures.GuardianRelation memory _relation
    ) internal view returns (bool) {
        return isActiveRelationship(_relation) && hasPermission(_relation, 2);
    }
    
    /**
     * @notice Verify guardian via external contract call
     * @param _registryAddress Address of guardian registry contract
     * @param _guardian Guardian address to verify
     * @param _ward Ward address
     * @return isValid True if guardian is valid
     * @dev Uses staticcall for gas efficiency and security
     */
    function verifyGuardianExternal(
        address _registryAddress,
        address _guardian,
        address _ward
    ) internal returns (bool isValid) {
        if (_registryAddress == address(0)) {
            return false;
        }
        
        // Prepare function selector for isActiveGuardian(address,address)
        bytes memory data = abi.encodeWithSignature(
            "isActiveGuardian(address,address)",
            _guardian,
            _ward
        );
        
        // Make static call to registry
        (bool success, bytes memory result) = _registryAddress.staticcall(data);
        
        if (success && result.length >= 32) {
            isValid = abi.decode(result, (bool));
            emit GuardianVerificationPerformed(_guardian, _ward, isValid, block.timestamp);
            return isValid;
        }
        
        return false;
    }
    
    /**
     * @notice Create a new guardian relationship
     * @param _guardian Guardian address
     * @param _ward Ward address
     * @param _type Guardian type
     * @param _duration Duration in seconds (0 for permanent)
     * @param _canManage Can manage records
     * @param _canGrant Can grant access
     * @param _canInherit Can inherit records
     * @return relation New guardian relationship
     */
    function createRelationship(
        address _guardian,
        address _ward,
        DataStructures.GuardianType _type,
        uint256 _duration,
        bool _canManage,
        bool _canGrant,
        bool _canInherit
    ) internal view returns (DataStructures.GuardianRelation memory relation) {
        require(_guardian != address(0), "Invalid guardian");
        require(_ward != address(0), "Invalid ward");
        require(_guardian != _ward, "Cannot be guardian of self");
        
        uint32 expiresAt = _duration > 0 
            ? uint32(block.timestamp + _duration)
            : 0;
            
        relation = DataStructures.GuardianRelation({
            guardian: _guardian,
            ward: _ward,
            guardianType: uint8(_type),
            permissions: DataStructures.packPermissions(_canManage, _canGrant, _canInherit),
            isActive: true,
            establishedAt: uint32(block.timestamp),
            expiresAt: expiresAt
        });
        
        return relation;
    }
    
    /**
     * @notice Check if guardian type allows permanent relationship
     * @param _type Guardian type
     * @return isPermanent True if type can be permanent
     */
    function canBePermanent(DataStructures.GuardianType _type) internal pure returns (bool) {
        return _type == DataStructures.GuardianType.Parent ||
               _type == DataStructures.GuardianType.LegalGuardian;
    }
    
    /**
     * @notice Check if guardian type is emergency-capable
     * @param _type Guardian type
     * @return isEmergency True if emergency type
     */
    function isEmergencyType(DataStructures.GuardianType _type) internal pure returns (bool) {
        return _type == DataStructures.GuardianType.Emergency ||
               _type == DataStructures.GuardianType.Healthcare;
    }
    
    /**
     * @notice Validate guardian relationship parameters
     * @param _guardian Guardian address
     * @param _ward Ward address
     * @param _type Guardian type
     * @param _duration Duration in seconds
     * @return isValid True if parameters are valid
     * @return error Error message if invalid
     */
    function validateRelationshipParams(
        address _guardian,
        address _ward,
        DataStructures.GuardianType _type,
        uint256 _duration
    ) internal pure returns (bool isValid, string memory error) {
        if (_guardian == address(0)) {
            return (false, "Invalid guardian address");
        }
        
        if (_ward == address(0)) {
            return (false, "Invalid ward address");
        }
        
        if (_guardian == _ward) {
            return (false, "Cannot be guardian of self");
        }
        
        // Temporary guardianship must have duration
        if (_type == DataStructures.GuardianType.Temporary && _duration == 0) {
            return (false, "Temporary guardianship requires duration");
        }
        
        // Emergency guardianship has max duration of 30 days
        if (_type == DataStructures.GuardianType.Emergency && _duration > 30 days) {
            return (false, "Emergency guardianship max 30 days");
        }
        
        return (true, "");
    }
    
    /**
     * @notice Calculate age from birth timestamp
     * @param _birthTimestamp Birth date as timestamp
     * @return age Age in years
     */
    function calculateAge(uint256 _birthTimestamp) internal view returns (uint256 age) {
        if (_birthTimestamp == 0 || _birthTimestamp > block.timestamp) {
            return 0;
        }
        
        age = (block.timestamp - _birthTimestamp) / 365 days;
        return age;
    }
    
    /**
     * @notice Check if person has reached majority age
     * @param _birthTimestamp Birth date as timestamp
     * @param _majorityAge Age of majority in years
     * @return hasMajority True if reached majority
     */
    function hasReachedMajority(
        uint256 _birthTimestamp,
        uint256 _majorityAge
    ) internal view returns (bool) {
        return calculateAge(_birthTimestamp) >= _majorityAge;
    }
    
    /**
     * @notice Find guardian relationship in array
     * @param _relations Array of guardian relationships
     * @param _guardian Guardian address to find
     * @param _ward Ward address to find
     * @return found Whether relationship was found
     * @return index Index in array if found
     */
    function findRelationship(
        DataStructures.GuardianRelation[] memory _relations,
        address _guardian,
        address _ward
    ) internal pure returns (bool found, uint256 index) {
        for (uint256 i = 0; i < _relations.length; i++) {
            if (_relations[i].guardian == _guardian && 
                _relations[i].ward == _ward) {
                return (true, i);
            }
        }
        return (false, 0);
    }
    
    /**
     * @notice Count active relationships for a guardian
     * @param _relations Array of guardian relationships
     * @param _guardian Guardian address
     * @return count Number of active relationships
     */
    function countActiveRelationships(
        DataStructures.GuardianRelation[] memory _relations,
        address _guardian
    ) internal view returns (uint256 count) {
        for (uint256 i = 0; i < _relations.length; i++) {
            if (_relations[i].guardian == _guardian && 
                isActiveRelationship(_relations[i])) {
                count++;
            }
        }
        return count;
    }
    
    /**
     * @notice Check if any guardian has emergency access
     * @param _relations Array of guardian relationships
     * @return hasEmergency True if any guardian has emergency type
     * @return guardian Address of emergency guardian if found
     */
    function hasEmergencyGuardian(
        DataStructures.GuardianRelation[] memory _relations
    ) internal view returns (bool hasEmergency, address guardian) {
        for (uint256 i = 0; i < _relations.length; i++) {
            if (isActiveRelationship(_relations[i]) && 
                isEmergencyType(DataStructures.GuardianType(_relations[i].guardianType))) {
                return (true, _relations[i].guardian);
            }
        }
        return (false, address(0));
    }
}