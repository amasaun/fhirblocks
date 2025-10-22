# FHIRBlocks Platform

**Decentralized health data management platform for developers**

FHIRBlocks is an open-source blockchain platform that enables developers to build patient-centric health applications with privacy, security, and patient ownership at the core.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![npm version](https://badge.fury.io/js/%40fhirblocks%2Fsdk.svg)](https://www.npmjs.com/package/@fhirblocks/sdk)

## 🎯 What is FHIRBlocks?

FHIRBlocks is a **platform**, not an app. It provides:

- 🔐 **Smart Contracts** for access control and record ownership
- 🌐 **Gateway API** for data ingestion and IPFS integration
- 📦 **Developer SDK** for easy integration
- 🔒 **Client-side encryption** with patient-controlled keys
- ⚡ **L2 blockchain** for low-cost, fast transactions

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│              Your Health Applications                    │
│   (Patient apps, EHR integrations, research platforms)  │
└─────────────────────────────────────────────────────────┘
                           │
                           │ npm install @fhirblocks/sdk
                           ▼
┌─────────────────────────────────────────────────────────┐
│                  FHIRBlocks Platform                     │
│                                                           │
│  Smart Contracts  │  Gateway API  │  Developer SDK      │
│  (Blockchain)     │  (Node.js)    │  (TypeScript)       │
└─────────────────────────────────────────────────────────┘
```

## 📦 Repository Structure

This is a Turborepo monorepo containing the entire platform:

```
fhirblocks/
├── packages/
│   ├── protocol/          Smart contracts (Solidity)
│   ├── sdk/               Developer SDK (TypeScript)
│   ├── types/             Shared types
│   └── contracts/         ABIs and addresses
├── apps/
│   └── gateway/           Gateway API service
└── examples/
    └── basic-integration/ Example app
```

## 🚀 Quick Start for Developers

### Install the SDK

```bash
npm install @fhirblocks/sdk
```

### Use in Your App

```typescript
import { FHIRBlocksClient } from '@fhirblocks/sdk';

const client = new FHIRBlocksClient({
  gatewayUrl: 'https://api.fhirblocks.io',
  network: 'arbitrum-sepolia',
  signer: yourEthersSigner
});

// Upload a health record
const record = await client.uploadRecord({
  file: myFile,
  name: 'Lab Results',
  resourceType: 'DiagnosticReport'
});

// Grant access to a provider
await client.grantAccess({
  granteeAddress: providerAddress,
  cid: record.cid,
  durationSeconds: 7 * 24 * 60 * 60 // 7 days
});
```

See the [SDK Documentation](./packages/sdk/README.md) for complete API reference.

## 🛠️ Development Setup (Contributing to Platform)

### Prerequisites

- Node.js >= 18
- npm >= 9
- Docker (optional)

### Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/fhirblocks.git
cd fhirblocks

# Install all dependencies
npm install

# Copy environment variables
cp .env.example .env
# Edit .env with your credentials

# Build all packages
npm run build
```

### Development

```bash
# Start all services
npm run dev

# This starts:
# - Hardhat node (localhost:8545)
# - Gateway API (localhost:3001)
# - Example app (localhost:5173)
```

### Deploy Contracts

```bash
# Deploy to local network
npm run deploy:local

# Deploy to testnet
npm run deploy:testnet
```

## 📚 Documentation

- **[SDK Reference](./packages/sdk/README.md)** - Complete SDK documentation
- **[Protocol Specification](./packages/protocol/README.md)** - Smart contract details
- **[Gateway API](./apps/gateway/README.md)** - API endpoints and usage
- **[Example App](./examples/basic-integration/README.md)** - Integration tutorial

## 🔧 Available Commands

```bash
# Development
npm run dev          # Start all services
npm run build        # Build all packages
npm run test         # Run all tests
npm run lint         # Lint all packages
npm run typecheck    # Type check all packages

# Smart Contracts
npm run compile      # Compile contracts
npm run deploy:local # Deploy to localhost
npm run deploy:testnet # Deploy to testnet

# Utilities
npm run clean        # Clean build artifacts
npm run format       # Format code
```

## 📦 Published Packages

- **[@fhirblocks/sdk](https://www.npmjs.com/package/@fhirblocks/sdk)** - Main developer SDK
- **[@fhirblocks/types](https://www.npmjs.com/package/@fhirblocks/types)** - TypeScript types
- **[@fhirblocks/contracts](https://www.npmjs.com/package/@fhirblocks/contracts)** - Contract ABIs

## 🔐 Security Principles

1. **No PHI on-chain** - Only encrypted IPFS CIDs stored on blockchain
2. **Client-side encryption** - Data encrypted before leaving user's device
3. **Patient ownership** - Patients control access via smart contracts
4. **Auditability** - All access grants recorded immutably
5. **Granular permissions** - Time-limited, revocable access

## 🛣️ Roadmap

- [x] Core smart contracts (Registry, AccessControl)
- [x] Gateway API with IPFS integration
- [x] Developer SDK with React hooks
- [ ] SMART on FHIR integration
- [ ] Mobile SDK (React Native)
- [ ] Analytics dashboard
- [ ] Multi-chain support

## 🤝 Contributing

We welcome contributions! Please see [CONTRIBUTING.md](./CONTRIBUTING.md).

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

MIT License - see [LICENSE](./LICENSE) for details

## 🔗 Links

- [Documentation](https://docs.fhirblocks.io) (coming soon)
- [API Status](https://status.fhirblocks.io) (coming soon)
- [Twitter](https://twitter.com/fhirblocks) (coming soon)
- [Discord](https://discord.gg/fhirblocks) (coming soon)

## 🏥 Example Applications

- **[Cleanbill](https://github.com/yourusername/cleanbill)** - Reference patient health records app
- More coming soon!

---

Built with ❤️ for patient-centric healthcare

**Note**: This is the platform repository. If you're looking to build an app using FHIRBlocks, start with the [SDK documentation](./packages/sdk/README.md).
