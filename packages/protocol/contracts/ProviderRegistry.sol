// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";

/**
 * @title ProviderRegistry
 * @notice Registry for healthcare providers with verification and bulk patient management
 * @dev Security: KYC/verification required, role-based access control
 */
contract ProviderRegistry is 
    OwnableUpgradeable, 
    PausableUpgradeable, 
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable 
{
    /// @notice Provider types
    enum ProviderType {
        Doctor,
        Hospital,
        Laboratory,
        Pharmacy,
        Specialist,
        EmergencyServices,
        Other
    }

    /// @notice Provider verification status
    enum VerificationStatus {
        Unverified,
        Pending,
        Verified,
        Suspended,
        Revoked
    }

    /// @notice Provider information structure
    struct Provider {
        string name;                    // Provider/Organization name
        ProviderType providerType;      // Type of provider
        VerificationStatus status;      // Verification status
        string licenseNumber;            // Medical license number (encrypted)
        string specialty;                // Medical specialty
        string metadata;                 // Additional encrypted metadata
        uint256 registeredAt;            // Registration timestamp
        uint256 verifiedAt;              // Verification timestamp
        address verifier;                // Address that verified the provider
        bool isEmergencyProvider;        // Can access emergency protocols
    }

    /// @notice Patient-Provider relationship
    struct PatientRelation {
        address patient;
        uint256 establishedAt;
        bool isPrimaryCare;
        bool isActive;
    }

    /// @notice Main storage mappings
    mapping(address => Provider) private _providers;
    mapping(address => bool) private _isRegistered;
    mapping(address => PatientRelation[]) private _providerPatients;
    mapping(address => address[]) private _patientProviders;
    mapping(address => mapping(address => bool)) private _activeRelationships;
    
    /// @notice Verifier management
    mapping(address => bool) private _verifiers;
    
    /// @notice Statistics
    uint256 public totalProviders;
    uint256 public verifiedProviders;
    mapping(ProviderType => uint256) public providersByType;
    
    /// @notice Events
    event ProviderRegistered(
        address indexed provider,
        string name,
        ProviderType providerType,
        uint256 timestamp
    );
    
    event ProviderVerified(
        address indexed provider,
        address indexed verifier,
        uint256 timestamp
    );
    
    event ProviderSuspended(
        address indexed provider,
        address indexed suspender,
        string reason,
        uint256 timestamp
    );
    
    event ProviderRevoked(
        address indexed provider,
        address indexed revoker,
        string reason,
        uint256 timestamp
    );
    
    event PatientRelationshipEstablished(
        address indexed provider,
        address indexed patient,
        bool isPrimaryCare,
        uint256 timestamp
    );
    
    event PatientRelationshipEnded(
        address indexed provider,
        address indexed patient,
        uint256 timestamp
    );
    
    event VerifierAdded(address indexed verifier, uint256 timestamp);
    event VerifierRemoved(address indexed verifier, uint256 timestamp);

    /// @notice Modifiers
    modifier onlyVerifier() {
        require(_verifiers[msg.sender] || owner() == msg.sender, "Not a verifier");
        _;
    }
    
    modifier onlyVerifiedProvider() {
        require(
            _isRegistered[msg.sender] && 
            _providers[msg.sender].status == VerificationStatus.Verified,
            "Not a verified provider"
        );
        _;
    }
    
    modifier onlyRegisteredProvider() {
        require(_isRegistered[msg.sender], "Not a registered provider");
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
     * @notice Register a new healthcare provider
     * @param _name Provider name
     * @param _providerType Type of provider
     * @param _licenseNumber Medical license number
     * @param _specialty Medical specialty
     * @param _metadata Additional metadata
     * @dev Security: Basic registration, requires verification for access
     */
    function registerProvider(
        string memory _name,
        ProviderType _providerType,
        string memory _licenseNumber,
        string memory _specialty,
        string memory _metadata
    ) external whenNotPaused nonReentrant {
        require(!_isRegistered[msg.sender], "Already registered");
        require(bytes(_name).length > 0, "Name required");
        require(bytes(_licenseNumber).length > 0, "License required");
        
        _providers[msg.sender] = Provider({
            name: _name,
            providerType: _providerType,
            status: VerificationStatus.Pending,
            licenseNumber: _licenseNumber,
            specialty: _specialty,
            metadata: _metadata,
            registeredAt: block.timestamp,
            verifiedAt: 0,
            verifier: address(0),
            isEmergencyProvider: false
        });
        
        _isRegistered[msg.sender] = true;
        totalProviders++;
        providersByType[_providerType]++;
        
        emit ProviderRegistered(msg.sender, _name, _providerType, block.timestamp);
    }

    /**
     * @notice Verify a provider's credentials
     * @param _provider Provider address to verify
     * @param _setEmergencyAccess Grant emergency access privileges
     * @dev Only verifiers can call this
     */
    function verifyProvider(
        address _provider,
        bool _setEmergencyAccess
    ) external onlyVerifier whenNotPaused {
        require(_isRegistered[_provider], "Provider not registered");
        Provider storage provider = _providers[_provider];
        require(
            provider.status == VerificationStatus.Pending || 
            provider.status == VerificationStatus.Unverified,
            "Invalid status for verification"
        );
        
        provider.status = VerificationStatus.Verified;
        provider.verifiedAt = block.timestamp;
        provider.verifier = msg.sender;
        provider.isEmergencyProvider = _setEmergencyAccess;
        
        verifiedProviders++;
        
        emit ProviderVerified(_provider, msg.sender, block.timestamp);
    }

    /**
     * @notice Suspend a provider
     * @param _provider Provider to suspend
     * @param _reason Reason for suspension
     */
    function suspendProvider(
        address _provider,
        string memory _reason
    ) external onlyVerifier whenNotPaused {
        require(_isRegistered[_provider], "Provider not registered");
        Provider storage provider = _providers[_provider];
        require(provider.status == VerificationStatus.Verified, "Provider not verified");
        
        provider.status = VerificationStatus.Suspended;
        
        if (verifiedProviders > 0) {
            verifiedProviders--;
        }
        
        emit ProviderSuspended(_provider, msg.sender, _reason, block.timestamp);
    }

    /**
     * @notice Revoke a provider's registration
     * @param _provider Provider to revoke
     * @param _reason Reason for revocation
     */
    function revokeProvider(
        address _provider,
        string memory _reason
    ) external onlyVerifier whenNotPaused {
        require(_isRegistered[_provider], "Provider not registered");
        Provider storage provider = _providers[_provider];
        
        if (provider.status == VerificationStatus.Verified && verifiedProviders > 0) {
            verifiedProviders--;
        }
        
        provider.status = VerificationStatus.Revoked;
        
        emit ProviderRevoked(_provider, msg.sender, _reason, block.timestamp);
    }

    /**
     * @notice Establish patient-provider relationship
     * @param _patient Patient address
     * @param _isPrimaryCare Whether this is primary care relationship
     * @dev Called by verified providers
     */
    function establishPatientRelationship(
        address _patient,
        bool _isPrimaryCare
    ) external onlyVerifiedProvider whenNotPaused {
        require(_patient != address(0), "Invalid patient");
        require(!_activeRelationships[msg.sender][_patient], "Relationship exists");
        
        _providerPatients[msg.sender].push(PatientRelation({
            patient: _patient,
            establishedAt: block.timestamp,
            isPrimaryCare: _isPrimaryCare,
            isActive: true
        }));
        
        _patientProviders[_patient].push(msg.sender);
        _activeRelationships[msg.sender][_patient] = true;
        
        emit PatientRelationshipEstablished(
            msg.sender, 
            _patient, 
            _isPrimaryCare, 
            block.timestamp
        );
    }

    /**
     * @notice End patient-provider relationship
     * @param _patient Patient address
     */
    function endPatientRelationship(address _patient) external whenNotPaused {
        require(_activeRelationships[msg.sender][_patient], "No relationship");
        
        // Mark relationship as inactive
        PatientRelation[] storage relations = _providerPatients[msg.sender];
        for (uint256 i = 0; i < relations.length; i++) {
            if (relations[i].patient == _patient && relations[i].isActive) {
                relations[i].isActive = false;
                break;
            }
        }
        
        _activeRelationships[msg.sender][_patient] = false;
        
        emit PatientRelationshipEnded(msg.sender, _patient, block.timestamp);
    }

    /**
     * @notice Get all patients for a provider
     * @param _provider Provider address
     * @param _activeOnly Return only active relationships
     * @return patients Array of patient addresses
     * @return relations Array of relationship details
     */
    function getProviderPatients(
        address _provider,
        bool _activeOnly
    ) external view returns (
        address[] memory patients,
        PatientRelation[] memory relations
    ) {
        PatientRelation[] memory allRelations = _providerPatients[_provider];
        
        if (!_activeOnly) {
            // Return all relationships
            patients = new address[](allRelations.length);
            for (uint256 i = 0; i < allRelations.length; i++) {
                patients[i] = allRelations[i].patient;
            }
            return (patients, allRelations);
        }
        
        // Count active relationships
        uint256 activeCount = 0;
        for (uint256 i = 0; i < allRelations.length; i++) {
            if (allRelations[i].isActive) {
                activeCount++;
            }
        }
        
        patients = new address[](activeCount);
        relations = new PatientRelation[](activeCount);
        uint256 currentIndex = 0;
        
        for (uint256 i = 0; i < allRelations.length && currentIndex < activeCount; i++) {
            if (allRelations[i].isActive) {
                patients[currentIndex] = allRelations[i].patient;
                relations[currentIndex] = allRelations[i];
                currentIndex++;
            }
        }
        
        return (patients, relations);
    }

    /**
     * @notice Get all providers for a patient
     * @param _patient Patient address
     * @return providers Array of provider addresses
     */
    function getPatientProviders(address _patient) 
        external 
        view 
        returns (address[] memory providers) 
    {
        return _patientProviders[_patient];
    }

    /**
     * @notice Get provider information
     * @param _provider Provider address
     * @return provider Provider details
     */
    function getProvider(address _provider) 
        external 
        view 
        returns (Provider memory provider) 
    {
        require(_isRegistered[_provider], "Provider not registered");
        return _providers[_provider];
    }

    /**
     * @notice Check if provider is verified
     * @param _provider Provider address
     * @return isVerified True if verified
     */
    function isVerifiedProvider(address _provider) 
        external 
        view 
        returns (bool isVerified) 
    {
        return _isRegistered[_provider] && 
               _providers[_provider].status == VerificationStatus.Verified;
    }

    /**
     * @notice Check if provider has emergency access
     * @param _provider Provider address
     * @return hasAccess True if has emergency access
     */
    function hasEmergencyAccess(address _provider) 
        external 
        view 
        returns (bool hasAccess) 
    {
        return _isRegistered[_provider] && 
               _providers[_provider].status == VerificationStatus.Verified &&
               _providers[_provider].isEmergencyProvider;
    }

    /**
     * @notice Update provider metadata
     * @param _metadata New metadata
     */
    function updateProviderMetadata(string memory _metadata) 
        external 
        onlyRegisteredProvider 
        whenNotPaused 
    {
        _providers[msg.sender].metadata = _metadata;
    }

    /**
     * @notice Add a verifier
     * @param _verifier Verifier address
     */
    function addVerifier(address _verifier) external onlyOwner {
        require(_verifier != address(0), "Invalid verifier");
        require(!_verifiers[_verifier], "Already a verifier");
        
        _verifiers[_verifier] = true;
        emit VerifierAdded(_verifier, block.timestamp);
    }

    /**
     * @notice Remove a verifier
     * @param _verifier Verifier address
     */
    function removeVerifier(address _verifier) external onlyOwner {
        require(_verifiers[_verifier], "Not a verifier");
        
        _verifiers[_verifier] = false;
        emit VerifierRemoved(_verifier, block.timestamp);
    }

    /**
     * @notice Check if address is a verifier
     * @param _address Address to check
     * @return isVerifier True if verifier
     */
    function isVerifier(address _address) external view returns (bool) {
        return _verifiers[_address];
    }

    /**
     * @notice Get provider statistics by type
     * @return types Array of provider types
     * @return counts Array of counts per type
     */
    function getProviderStatsByType() 
        external 
        view 
        returns (string[] memory types, uint256[] memory counts) 
    {
        types = new string[](7);
        counts = new uint256[](7);
        
        types[0] = "Doctor";
        types[1] = "Hospital";
        types[2] = "Laboratory";
        types[3] = "Pharmacy";
        types[4] = "Specialist";
        types[5] = "EmergencyServices";
        types[6] = "Other";
        
        for (uint256 i = 0; i < 7; i++) {
            counts[i] = providersByType[ProviderType(i)];
        }
        
        return (types, counts);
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
    function _authorizeUpgrade(address newImplementation) 
        internal 
        override 
        onlyOwner 
    {}
}