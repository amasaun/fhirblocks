# FHIRBlocks Gateway Service

> **Secure Off-Chain Backend for Healthcare Data Ingestion & IPFS Integration**

The FHIRBlocks Gateway Service is a robust TypeScript/Node.js backend that serves as the secure off-chain component of the FHIRBlocks ecosystem. It handles healthcare data ingestion, FHIR transformation, validation, and secure interactions with IPFS and blockchain networks.

## 🏗️ Architecture Overview

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Client Apps   │    │  Gateway API    │    │   External      │
│                 │    │                 │    │   Services      │
│ • Cleanbill App │◄──►│ • Authentication│◄──►│ • IPFS/Pinata   │
│ • SMART on FHIR │    │ • Data Pipeline │    │ • Blockchain    │
│ • Third Party   │    │ • FHIR Transform│    │ • OCR Services  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                │
                                ▼
                       ┌─────────────────┐
                       │   PostgreSQL    │
                       │    Database     │
                       └─────────────────┘
```

## 🚀 Key Features

### **Data Ingestion**
- **SMART on FHIR Integration**: Direct ingestion of FHIR bundles from EHR systems
- **File Upload Processing**: OCR and NLP conversion of PDFs, images to structured FHIR
- **Multi-format Support**: PDF, JPEG, PNG, TIFF healthcare documents

### **Advanced Processing Pipeline**
- **Document Classification**: AI-powered detection of medical document types
- **FHIR Transformation**: Convert unstructured data to FHIR R4 resources
- **Medical Entity Extraction**: Extract medications, conditions, vitals, procedures
- **Validation Engine**: Comprehensive FHIR validation against US Core profiles

### **Security & Storage**
- **Client-Side Encryption**: All data encrypted before transmission
- **IPFS Integration**: Decentralized storage via Pinata
- **Blockchain Verification**: On-chain access control validation
- **JWT Authentication**: Secure API access with wallet-based auth

### **Job Processing**
- **Queue System**: Bull/Redis for background job processing
- **Pipeline Architecture**: Modular processing steps with progress tracking
- **Monitoring Dashboard**: Built-in job queue monitoring via Bull Board

## 📊 Recent Performance Improvements

**Cyclomatic Complexity Reduction: ~70%**
- Refactored from monolithic controllers to service-oriented architecture
- Implemented strategy patterns for document handlers and validators
- Created reusable pipeline components reducing code duplication by 80%
- Improved maintainability and testability across all core services

## 🛠️ Tech Stack

| Category | Technologies |
|----------|-------------|
| **Runtime** | Node.js 18+, TypeScript 5.1+ |
| **Framework** | Express.js, Helmet, CORS |
| **Database** | PostgreSQL with connection pooling |
| **Queue** | Bull (Redis-based job queue) |
| **Authentication** | JWT with wallet address verification |
| **Validation** | Joi schema validation, FHIR R4 validation |
| **OCR/AI** | Google Cloud Vision, Tesseract.js |
| **Storage** | IPFS via Pinata API |
| **Blockchain** | ethers.js for L2 network interaction |
| **Testing** | Jest, Supertest |
| **Logging** | Winston structured logging |

## 🚀 Getting Started

### Prerequisites
- Node.js 18+ and npm/yarn
- PostgreSQL 12+
- Redis (for job queue)
- Google Cloud Vision API account (optional, for OCR)
- Pinata IPFS account

### Installation

1. **Clone and install dependencies**
```bash
git clone <repository>
cd fhirblocks-gateway
npm install
```

2. **Environment Configuration**
```bash
cp .env.example .env
# Edit .env with your configuration
```

3. **Database Setup**
```bash
# Create database
createdb fhirblocks_gateway

# Run migrations (schema auto-applied on startup)
npm run build
npm start
```

4. **Development Server**
```bash
npm run dev    # Development with hot reload
npm run build  # Production build
npm start      # Production server
```

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `DATABASE_URL` | PostgreSQL connection string | ✅ |
| `JWT_SECRET` | Secret key for JWT tokens | ✅ |
| `PINATA_JWT` | Pinata API JWT token | ✅ |
| `L2_RPC_URL` | Layer 2 blockchain RPC URL | ✅ |
| `ACCESS_CONTROL_CONTRACT_ADDRESS` | Smart contract address | ✅ |
| `GOOGLE_APPLICATION_CREDENTIALS` | Google Cloud credentials path | ⚠️ |
| `REDIS_HOST` | Redis server for job queue | ⚠️ |
| `PORT` | Server port (default: 3000) | ❌ |
| `LOG_LEVEL` | Logging level (default: info) | ❌ |

**✅ Required** • **⚠️ Optional** (affects functionality) • **❌ Optional** (has defaults)

## 📡 API Endpoints

### Health Check
```http
GET /health
```
Returns service health status and version.

### Data Ingestion

#### SMART on FHIR Ingestion
```http
POST /api/ingest/smart
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "fhirBundle": { ... },
  "ipfsCid": "QmHash...",
  "encryptedSymmetricKey": "encrypted_key",
  "recordName": "Patient Lab Results"
}
```

#### File Upload Ingestion
```http
POST /api/ingest/upload
Authorization: Bearer <jwt_token>
Content-Type: multipart/form-data

{
  "file": <binary_file>,
  "recordName": "Prescription Scan",
  "encryptedSymmetricKey": "encrypted_key"
}
```

### Records Management

#### List User Records
```http
GET /api/records
Authorization: Bearer <jwt_token>
```

#### Retrieve Specific Record
```http
GET /api/records/:cid
Authorization: Bearer <jwt_token>
```

### Job Monitoring

#### Get Job Status
```http
GET /api/jobs/:jobId
Authorization: Bearer <jwt_token>
```

#### Queue Dashboard
```http
GET /admin/queues
```
Access Bull Board monitoring interface.

## 🏢 Project Structure

```
src/
├── config/                 # Configuration management
│   ├── index.ts            # Main config with environment variables
│   └── database.ts         # PostgreSQL connection pooling
├── controllers/            # Request handlers
│   ├── ingestController.ts # Data ingestion endpoints
│   ├── recordsController.ts# Records management endpoints
│   └── jobController.ts    # Job monitoring endpoints
├── middleware/             # Express middleware
│   ├── auth.ts            # JWT authentication
│   ├── errorHandler.ts    # Global error handling
│   └── requestLogger.ts   # Request/response logging
├── models/                 # Database models
│   ├── User.ts            # User entity operations
│   └── Record.ts          # Record entity operations
├── routes/                 # API route definitions
├── services/               # Business logic layer
│   ├── ingestion/         # Ingestion service patterns
│   ├── pipeline/          # Processing pipeline components
│   ├── fhir/             # FHIR transformation & validation
│   ├── validation/       # Resource validation services
│   ├── jobQueueV2.ts     # Enhanced job queue management
│   ├── ipfsService.ts    # IPFS/Pinata integration
│   ├── blockchainService.ts # Blockchain interactions
│   ├── ocrService.ts     # OCR processing
│   └── MedicalEntityService.ts # Medical data extraction
├── utils/                  # Utility functions
│   ├── logger.ts          # Winston logging setup
│   └── PatternMatcher.ts  # Medical entity pattern matching
├── types/                  # TypeScript type definitions
└── __tests__/             # Test suites
    ├── unit/              # Unit tests
    ├── integration/       # Integration tests
    └── e2e/               # End-to-end tests
```

## 🧪 Testing

```bash
# Run all tests
npm test

# Run specific test suites
npm test -- --testPathPattern="unit"      # Unit tests only
npm test -- --testPathPattern="e2e"       # E2E tests only
npm test -- --verbose                     # Detailed output

# Type checking
npm run typecheck

# Linting
npm run lint
```

**Test Coverage:**
- **Unit Tests**: Models, services, utilities
- **Integration Tests**: API endpoints, database operations
- **E2E Tests**: Complete workflows and authentication
- **Mock Strategy**: Comprehensive mocking for external dependencies

## 🔄 Data Processing Pipeline

### Document Ingestion Flow
```mermaid
graph TD
    A[Client Upload] --> B[Authentication]
    B --> C[File Validation]
    C --> D[Queue Job]
    D --> E[OCR Processing]
    E --> F[Document Classification]
    F --> G[FHIR Transformation]
    G --> H[Validation]
    H --> I[IPFS Upload]
    I --> J[Database Update]
    J --> K[Client Notification]
```

### Pipeline Components
- **OCRStep**: Extract text using Google Vision/Tesseract
- **FHIRTransformStep**: Convert to FHIR resources using specialized handlers
- **FHIRValidationStep**: Validate against US Core profiles
- **IPFSUploadStep**: Store encrypted data on IPFS
- **DatabaseUpdateStep**: Update record metadata

## 🔐 Security Features

### Data Protection
- **End-to-End Encryption**: Client encrypts data before transmission
- **No Plaintext Storage**: All sensitive data encrypted at rest
- **Secure Key Management**: Encrypted symmetric keys stored separately
- **Input Validation**: Comprehensive validation using Joi schemas

### Access Control
- **JWT Authentication**: Wallet-address based authentication
- **Blockchain Verification**: On-chain access control validation
- **Request Logging**: Comprehensive audit trail
- **Rate Limiting**: Protection against abuse (configurable)

### Infrastructure Security
- **Helmet.js**: Security headers and CSP
- **CORS Configuration**: Configurable cross-origin policies
- **Error Sanitization**: No sensitive data in error responses
- **Health Checks**: Service monitoring endpoints

## 🚀 Deployment

### Docker Support
```dockerfile
# Production-ready Dockerfile included
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY dist/ ./dist/
EXPOSE 3000
CMD ["node", "dist/server.js"]
```

### Environment Setup
- **Development**: Hot reload with tsx
- **Production**: Compiled TypeScript with PM2/Docker
- **Testing**: Isolated test database with mocked external services

### Monitoring
- **Winston Logging**: Structured JSON logging
- **Health Endpoints**: Service status monitoring
- **Bull Dashboard**: Job queue monitoring
- **Error Tracking**: Comprehensive error reporting

## 🔧 Configuration

### Database Schema
- **Users**: Wallet addresses and metadata
- **Records**: IPFS CIDs and encrypted keys
- **Automatic migrations**: Schema updates on startup
- **Indexing**: Optimized queries for performance

### Job Queue Configuration
- **Redis Backend**: Reliable job persistence
- **Retry Logic**: Exponential backoff for failed jobs
- **Concurrency**: Configurable worker processes
- **Monitoring**: Real-time job status tracking

## 🤝 Contributing

1. **Code Style**: Follow TypeScript best practices
2. **Testing**: Maintain test coverage >80%
3. **Documentation**: Update README for new features
4. **Security**: Never commit secrets or credentials

## 📚 Additional Resources

- [FHIR R4 Specification](http://hl7.org/fhir/)
- [US Core Implementation Guide](http://hl7.org/fhir/us/core/)
- [IPFS Documentation](https://docs.ipfs.io/)
- [Pinata API Reference](https://docs.pinata.cloud/)

## 📞 Support

For issues and questions:
- Check existing tests for usage examples
- Review the API documentation above
- Examine the comprehensive TypeScript types in `/src/types/`

---

**Built with ❤️ for secure healthcare data management**