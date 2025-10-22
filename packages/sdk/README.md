# @fhirblocks/sdk

Official SDK for building applications on the FHIRBlocks platform.

## Installation

```bash
npm install @fhirblocks/sdk
# or
yarn add @fhirblocks/sdk
```

## Quick Start

```typescript
import { FHIRBlocksClient } from '@fhirblocks/sdk';
import { ethers } from 'ethers';

// Initialize the client
const client = new FHIRBlocksClient({
  gatewayUrl: 'https://api.fhirblocks.io',
  network: 'arbitrum-sepolia',
  signer: yourEthersSigner
});

// Upload a health record
const record = await client.uploadRecord({
  file: myFile,
  name: 'Lab Results - June 2024',
  resourceType: 'DiagnosticReport',
  tags: ['lab', 'bloodwork']
});

// Grant access to a doctor
const txHash = await client.grantAccess({
  granteeAddress: '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb',
  cid: record.cid,
  durationSeconds: 7 * 24 * 60 * 60 // 7 days
});
```

## React Integration

```typescript
import { useFHIRBlocksRecords, useGrantAccess } from '@fhirblocks/sdk/react';

function MyHealthDashboard() {
  const { records, loading } = useFHIRBlocksRecords(client);
  const { grant, granting } = useGrantAccess(client);

  const handleShare = async (recordCid: string, doctorAddress: string) => {
    await grant({
      granteeAddress: doctorAddress,
      cid: recordCid,
      durationSeconds: 30 * 24 * 60 * 60 // 30 days
    });
  };

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      {records.map(record => (
        <RecordCard
          key={record.cid}
          record={record}
          onShare={handleShare}
        />
      ))}
    </div>
  );
}
```

## API Reference

### FHIRBlocksClient

Main client for interacting with the FHIRBlocks platform.

#### Constructor

```typescript
new FHIRBlocksClient(config: FHIRBlocksConfig)
```

**Config Options:**
- `gatewayUrl` (string): URL of the FHIRBlocks Gateway API
- `network` (NetworkType): Blockchain network ('localhost' | 'sepolia' | 'arbitrum-sepolia' | 'polygon-mumbai' | 'mainnet')
- `provider` (ethers.Provider, optional): Custom ethers provider
- `signer` (ethers.Signer, optional): Signer for blockchain transactions
- `authToken` (string, optional): JWT token for API authentication

#### Methods

##### uploadRecord(request: RecordUploadRequest)

Upload a new health record to the platform.

```typescript
const record = await client.uploadRecord({
  file: myFile,              // File | Buffer
  name: 'Lab Results',       // string
  resourceType: 'DiagnosticReport',  // FHIR resource type
  tags: ['lab', 'routine']   // string[] (optional)
});
```

##### getRecords(page?: number, pageSize?: number)

Get paginated list of user's records.

```typescript
const { items, total, hasMore } = await client.getRecords(1, 20);
```

##### getRecord(cid: string)

Get a specific record by its IPFS CID.

```typescript
const record = await client.getRecord('Qm...');
```

##### grantAccess(request: GrantAccessRequest)

Grant access to a record.

```typescript
const txHash = await client.grantAccess({
  granteeAddress: '0x...',
  cid: 'Qm...',
  durationSeconds: 7 * 24 * 60 * 60  // 7 days
});
```

##### revokeAccess(request: RevokeAccessRequest)

Revoke a previously granted access.

```typescript
const txHash = await client.revokeAccess({
  grantId: '0x...'
});
```

##### verifyAccess(request: VerifyAccessRequest)

Check if an address has access to a record.

```typescript
const { hasAccess } = await client.verifyAccess({
  viewerAddress: '0x...',
  cid: 'Qm...'
});
```

### React Hooks

#### useFHIRBlocksRecords(client, page?, pageSize?)

Fetch and manage user's health records.

```typescript
const { records, loading, error, hasMore, refetch } = useFHIRBlocksRecords(client);
```

#### useUploadRecord(client)

Upload records with loading state.

```typescript
const { upload, uploading, error } = useUploadRecord(client);
const record = await upload({ file, name, resourceType });
```

#### useAccessGrants(client)

Fetch access grants for the current user.

```typescript
const { grants, loading, error, refetch } = useAccessGrants(client);
```

#### useGrantAccess(client)

Grant access with transaction tracking.

```typescript
const { grant, granting, error, txHash } = useGrantAccess(client);
```

#### useRevokeAccess(client)

Revoke access with transaction tracking.

```typescript
const { revoke, revoking, error, txHash } = useRevokeAccess(client);
```

### Cryptography Utilities

```typescript
import { encryptRecord, decryptRecord, generateSymmetricKey } from '@fhirblocks/sdk/crypto';

// Generate encryption key
const key = await generateSymmetricKey();

// Encrypt FHIR data
const encrypted = await encryptRecord(fhirData, key);

// Decrypt FHIR data
const decrypted = await decryptRecord(encrypted);
```

## Network Configuration

### Localhost (Development)
```typescript
const client = new FHIRBlocksClient({
  gatewayUrl: 'http://localhost:3001',
  network: 'localhost'
});
```

### Sepolia Testnet
```typescript
const client = new FHIRBlocksClient({
  gatewayUrl: 'https://testnet-api.fhirblocks.io',
  network: 'sepolia'
});
```

### Arbitrum Sepolia (L2 Testnet)
```typescript
const client = new FHIRBlocksClient({
  gatewayUrl: 'https://testnet-api.fhirblocks.io',
  network: 'arbitrum-sepolia'
});
```

### Production
```typescript
const client = new FHIRBlocksClient({
  gatewayUrl: 'https://api.fhirblocks.io',
  network: 'mainnet'
});
```

## TypeScript Support

This SDK is written in TypeScript and includes complete type definitions.

```typescript
import type {
  RecordMetadata,
  AccessGrant,
  FHIRResource,
  GrantAccessRequest
} from '@fhirblocks/sdk';
```

## License

MIT
