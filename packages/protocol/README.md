# FHIRBlocks Smart Contracts

Secure, decentralized smart contracts for patient-controlled health data management. **NO PHI IS STORED ON-CHAIN** - only IPFS CIDs and access permissions.

## Architecture

### Core Contracts

1. **FHIRBlocksRegistry** - Master registry for IPFS health record pointers
   - Add/update/deactivate records
   - Version control and inheritance
   - Batch operations
   - Guardian record management
   - Multi-generational medical history

2. **AccessControl** - Permission management system
   - Time-based and indefinite grants
   - Provider-to-provider delegation
   - Guardian access management
   - Inherited record permissions
   - Family-aware access verification

3. **ProviderRegistry** - Healthcare provider verification
   - KYC/verification system
   - Provider relationships
   - Emergency access protocols
   - Multi-patient management

4. **FamilyRegistry** - 🆕 Family and guardian management
   - Parent-child relationships
   - Guardian authorization system
   - Age of majority transitions
   - Multi-generational inheritance
   - Emergency guardianship protocols

## Security Features

- **Zero PHI on-chain** - Only IPFS CIDs stored
- **UUPS Upgradeability** - Future-proof architecture
- **ReentrancyGuard** - Protection against attacks
- **Pausable** - Emergency circuit breaker
- **Role-based access** - Granular permissions

## Quick Start

```bash
# Install dependencies
npm install

# Compile contracts
npm run compile

# Run tests
npm test

# Deploy to local network
npm run node
npm run deploy:localhost
```

## Testing

```bash
# Run all tests
npm test

# Run specific test suite
npx hardhat test test/FHIRBlocksRegistry.test.js
npx hardhat test test/AccessControl.test.js
npx hardhat test test/Integration.test.js

# Generate coverage report
npm run test:coverage
```

## Deployment

1. Configure network in `hardhat.config.js`
2. Set environment variables:
   ```bash
   export PRIVATE_KEY="your-private-key"
   export INFURA_API_KEY="your-infura-key"
   export ETHERSCAN_API_KEY="your-etherscan-key"
   ```
3. Deploy:
   ```bash
   npm run deploy:testnet  # For testnet
   npm run deploy:mainnet  # For mainnet
   ```

## Key Features

### For Patients
- Complete control over medical records
- Grant/revoke access anytime
- Time-based or indefinite permissions
- Family medical history inheritance
- Guardian management for minors
- Audit trail of all access

### For Families
- **Guardian Management**: Parents/guardians control children's records
- **Age Transitions**: Automatic ownership transfer at majority age
- **Inheritance**: Pass medical records through generations
- **Shared History**: Build comprehensive family medical profiles
- **Emergency Access**: Temporary guardianship support

### For Providers
- Verified provider registry
- Patient relationship management
- Delegate access to specialists
- Multi-generational patient data
- Guardian permission verification
- Bulk patient operations

### For Developers
- Gas-optimized batch operations
- Comprehensive event system
- Family-aware smart contracts
- Upgradeable architecture
- Integration-ready interfaces

## Gas Optimization

- Packed structs for efficient storage
- Batch operations reduce transaction count
- Lazy deletion patterns
- Optimized query functions

## License

MIT