// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title DataStructures
 * @notice Optimized data structures used across FHIRBlocks contracts
 * @dev Gas-optimized struct packing and common data types
 */
library DataStructures {
    
    /**
     * @notice Optimized record metadata structure (2 storage slots)
     * @dev Packed to minimize storage costs
     */
    struct RecordMetadata {
        bytes32 cidHash;        // IPFS CID hash (slot 1)
        bytes32 dataHash;       // Data integrity hash (slot 2 - first 32 bytes)
        uint32 timestamp;       // Unix timestamp (slot 2 - next 4 bytes)
        uint32 version;         // Version number (slot 2 - next 4 bytes)
        uint8 recordType;       // Record type enum (slot 2 - next 1 byte)
        bool isActive;          // Active status (slot 2 - next 1 byte)
        // Total: 32 + 32 + 4 + 4 + 1 + 1 = 74 bytes = 2 slots
    }
    
    /**
     * @notice Optimized access grant structure (3 storage slots)
     * @dev Packed for efficient storage
     */
    struct Grant {
        address grantee;        // Who has access (slot 1 - 20 bytes)
        uint32 grantedAt;       // When granted (slot 1 - 4 bytes)
        uint32 expiresAt;       // When expires (slot 1 - 4 bytes)
        uint8 accessLevel;      // Access level (slot 1 - 1 byte)
        bool isActive;          // Active status (slot 1 - 1 byte)
        bool isRevocable;       // Can be revoked (slot 1 - 1 byte)
        bool isDelegatable;     // Can be delegated (slot 1 - 1 byte)
        // Slot 1 total: 20 + 4 + 4 + 1 + 1 + 1 + 1 = 32 bytes
        
        bytes32 cidHash;        // Record CID hash (slot 2)
        bytes32 reasonHash;     // Reason hash (slot 3)
    }
    
    /**
     * @notice Optimized provider structure (4 storage slots)
     */
    struct Provider {
        address providerAddress;      // Provider address (slot 1 - 20 bytes)
        uint8 providerType;          // Type enum (slot 1 - 1 byte)
        uint8 verificationStatus;    // Status enum (slot 1 - 1 byte)
        bool isEmergencyProvider;    // Emergency access (slot 1 - 1 byte)
        uint32 registeredAt;         // Registration time (slot 1 - 4 bytes)
        uint32 verifiedAt;           // Verification time (slot 1 - 4 bytes)
        // Slot 1 total: 20 + 1 + 1 + 1 + 4 + 4 = 31 bytes
        
        bytes32 nameHash;            // Name hash (slot 2)
        bytes32 licenseHash;         // License hash (slot 3)
        bytes32 metadataHash;        // Metadata IPFS hash (slot 4)
    }
    
    /**
     * @notice Optimized guardian relationship (2 storage slots)
     */
    struct GuardianRelation {
        address guardian;        // Guardian address (slot 1 - 20 bytes)
        address ward;           // Ward address (slot 1 - 20 bytes continued into slot 2)
        uint8 guardianType;     // Type enum (slot 2 - 1 byte)
        uint8 permissions;      // Bit-packed permissions (slot 2 - 1 byte)
        bool isActive;          // Active status (slot 2 - 1 byte)
        uint32 establishedAt;   // When established (slot 2 - 4 bytes)
        uint32 expiresAt;       // When expires (slot 2 - 4 bytes)
        // Total: 20 + 20 + 1 + 1 + 1 + 4 + 4 = 51 bytes = 2 slots
    }
    
    /**
     * @notice Pagination parameters
     */
    struct PageRequest {
        uint256 offset;
        uint256 limit;
    }
    
    /**
     * @notice Constants for array limits (gas protection)
     */
    uint256 constant MAX_RECORDS_PER_PATIENT = 1000;
    uint256 constant MAX_GRANTS_PER_ENTITY = 500;
    uint256 constant MAX_FAMILY_MEMBERS = 50;
    uint256 constant MAX_BATCH_SIZE = 20;
    uint256 constant DEFAULT_PAGE_SIZE = 100;
    
    /**
     * @notice Record type enumeration
     */
    enum RecordType {
        Lab,
        Encounter,
        Medication,
        Imaging,
        Other
    }
    
    /**
     * @notice Provider type enumeration
     */
    enum ProviderType {
        Doctor,
        Hospital,
        Laboratory,
        Pharmacy,
        Specialist,
        EmergencyServices,
        Other
    }
    
    /**
     * @notice Verification status enumeration
     */
    enum VerificationStatus {
        Unverified,
        Pending,
        Verified,
        Suspended,
        Revoked
    }
    
    /**
     * @notice Guardian type enumeration
     */
    enum GuardianType {
        Parent,
        LegalGuardian,
        PowerOfAttorney,
        Healthcare,
        Temporary,
        Emergency
    }
    
    /**
     * @notice Access level enumeration
     */
    enum AccessLevel {
        None,
        ReadOnly,
        Write,
        Full,
        Emergency
    }
    
    /**
     * @notice Convert string to bytes32 hash
     * @param _text String to hash
     * @return Hash of the string
     */
    function stringToHash(string memory _text) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(_text));
    }
    
    /**
     * @notice Check if CID hash is valid (non-zero)
     * @param _cidHash CID hash to validate
     * @return True if valid
     */
    function isValidCidHash(bytes32 _cidHash) internal pure returns (bool) {
        return _cidHash != bytes32(0);
    }
    
    /**
     * @notice Pack permissions into uint8
     * @param _canManage Can manage records
     * @param _canGrant Can grant access
     * @param _canInherit Can inherit records
     * @return Packed permissions byte
     */
    function packPermissions(
        bool _canManage,
        bool _canGrant,
        bool _canInherit
    ) internal pure returns (uint8) {
        uint8 packed = 0;
        if (_canManage) packed |= 1;
        if (_canGrant) packed |= 2;
        if (_canInherit) packed |= 4;
        return packed;
    }
    
    /**
     * @notice Unpack permissions from uint8
     * @param _packed Packed permissions byte
     * @return canManage Can manage records
     * @return canGrant Can grant access
     * @return canInherit Can inherit records
     */
    function unpackPermissions(uint8 _packed) internal pure returns (
        bool canManage,
        bool canGrant,
        bool canInherit
    ) {
        canManage = (_packed & 1) != 0;
        canGrant = (_packed & 2) != 0;
        canInherit = (_packed & 4) != 0;
    }
    
    /**
     * @notice Check if timestamp is expired
     * @param _expiresAt Expiration timestamp
     * @return True if expired
     */
    function isExpired(uint32 _expiresAt) internal view returns (bool) {
        return _expiresAt > 0 && _expiresAt < block.timestamp;
    }
    
    /**
     * @notice Calculate page boundaries
     * @param _totalItems Total number of items
     * @param _page Page request parameters
     * @return start Start index
     * @return end End index (exclusive)
     */
    function calculatePageBounds(
        uint256 _totalItems,
        PageRequest memory _page
    ) internal pure returns (uint256 start, uint256 end) {
        start = _page.offset;
        if (start >= _totalItems) {
            return (0, 0);
        }
        
        end = start + _page.limit;
        if (end > _totalItems) {
            end = _totalItems;
        }
        
        return (start, end);
    }
}