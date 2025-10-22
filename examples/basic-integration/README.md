# FHIRBlocks Basic Integration Example

This example demonstrates how to build a simple health records application using the FHIRBlocks SDK.

## Features

- Wallet connection (MetaMask)
- Upload health records
- View record list
- Uses React hooks from the SDK

## Running the Example

1. Install dependencies:
```bash
npm install
```

2. Make sure the FHIRBlocks gateway is running:
```bash
# From the root of the monorepo
turbo run dev --filter=@fhirblocks/gateway
```

3. Start the example app:
```bash
npm run dev
```

4. Open http://localhost:5173

## Code Overview

### Initializing the Client

```typescript
import { FHIRBlocksClient } from '@fhirblocks/sdk';

const client = new FHIRBlocksClient({
  gatewayUrl: 'http://localhost:3001',
  network: 'localhost'
});
```

### Using React Hooks

```typescript
import { useFHIRBlocksRecords, useUploadRecord } from '@fhirblocks/sdk';

const { records, loading } = useFHIRBlocksRecords(client);
const { upload, uploading } = useUploadRecord(client);
```

### Uploading a Record

```typescript
const record = await upload({
  file: myFile,
  name: 'Lab Results',
  resourceType: 'DiagnosticReport'
});
```

## Next Steps

- Add access sharing functionality
- Implement record decryption
- Add SMART on FHIR integration
- Display FHIR resources in a user-friendly format
