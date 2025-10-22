# FHIRBlocks Gateway Service API Documentation

## Overview

The FHIRBlocks Gateway Service now supports automatic conversion of uploaded medical documents to FHIR R4 format using OCR, document analysis, and AI-powered transformation.

## Base URL
```
http://localhost:3000/api
```

## Authentication
All endpoints require JWT authentication via the `Authorization` header:
```
Authorization: Bearer <your-jwt-token>
```

---

## Data Ingestion Endpoints

### 1. SMART on FHIR Ingestion (Existing)

**POST** `/api/ingest/smart`

Receives pre-processed FHIR bundles from SMART on FHIR applications.

**Request Body:**
```json
{
  "fhirBundle": {}, // Valid FHIR R4 Bundle
  "ipfsCid": "QmXXXXX...", // IPFS CID of encrypted data
  "encryptedSymmetricKey": "encrypted_key_string",
  "recordName": "Lab Results - 2024"
}
```

**Response (201):**
```json
{
  "success": true,
  "data": {
    "recordId": "uuid",
    "ipfsCid": "QmXXXXX...",
    "name": "Lab Results - 2024",
    "createdAt": "2024-01-15T10:30:00Z"
  }
}
```

---

### 2. File Upload with FHIR Conversion (New)

**POST** `/api/ingest/upload`

Upload medical documents with optional automatic FHIR R4 conversion.

**Content-Type:** `multipart/form-data`

**Form Data:**
- `file` (File): Medical document (PDF, JPEG, PNG, TIFF, JSON)
- `recordName` (String): Human-readable name for the record
- `encryptedSymmetricKey` (String): Encrypted key for data security
- `convertToFHIR` (Boolean, optional): Set to `true` to enable FHIR conversion

**Supported File Types:**
- **PDF**: Medical records, lab reports, discharge summaries
- **Images**: Scanned documents, insurance cards, prescriptions
- **JSON**: Existing FHIR or structured medical data

**Response without conversion (201):**
```json
{
  "success": true,
  "data": {
    "recordId": "uuid",
    "ipfsCid": "QmXXXXX...",
    "name": "Lab Results",
    "fileSize": 1024000,
    "createdAt": "2024-01-15T10:30:00Z"
  }
}
```

**Response with conversion (202):**
```json
{
  "success": true,
  "data": {
    "recordId": "uuid",
    "name": "Lab Results",
    "status": "processing",
    "jobId": "123",
    "message": "Document queued for FHIR conversion. Check status using the job ID.",
    "createdAt": "2024-01-15T10:30:00Z"
  }
}
```

---

## Records Management Endpoints (Existing)

### 3. Get User Records

**GET** `/api/records`

Retrieve all records for the authenticated user.

**Response (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "name": "Lab Results - 2024",
      "recordType": "fhir",
      "ipfsCid": "QmXXXXX...",
      "metadata": {
        "documentType": "lab_report",
        "validationResult": {
          "valid": true,
          "errorCount": 0,
          "warningCount": 2
        }
      },
      "createdAt": "2024-01-15T10:30:00Z"
    }
  ]
}
```

### 4. Get Specific Record

**GET** `/api/records/:cid`

Retrieve a specific record by IPFS CID (requires blockchain permission verification).

---

## Job Management Endpoints (New)

### 5. Get Job Status

**GET** `/api/jobs/:queueName/:jobId/status`

Check the status of a FHIR conversion job.

**Path Parameters:**
- `queueName`: Queue name (`document-conversion`, `fhir-validation`, `ipfs-upload`)
- `jobId`: Job ID returned from upload endpoint

**Response (200):**
```json
{
  "success": true,
  "data": {
    "id": "123",
    "state": "completed",
    "progress": 100,
    "data": {
      "recordId": "uuid",
      "fileName": "lab_results.pdf"
    },
    "result": {
      "success": true,
      "ipfsCid": "QmYYYYY...",
      "documentType": "lab_report",
      "validationResult": {
        "valid": true,
        "errorCount": 0,
        "warningCount": 1
      }
    },
    "finishedOn": 1642251600000
  }
}
```

**Job States:**
- `waiting`: Job is in queue
- `active`: Job is being processed
- `completed`: Job finished successfully
- `failed`: Job encountered an error
- `delayed`: Job is delayed due to rate limiting

### 6. Job Queue Dashboard

**GET** `/api/jobs/admin/queues`

Access the Bull Board dashboard for monitoring job queues (admin access recommended in production).

---

## FHIR Conversion Pipeline

The conversion pipeline performs the following steps:

1. **Text Extraction**: Uses OCR (Google Cloud Vision API or Tesseract.js) to extract text from documents
2. **Document Type Detection**: Automatically identifies document types:
   - Lab reports
   - Prescriptions
   - Discharge summaries
   - Imaging reports
   - Clinical notes
   - Insurance cards
   - Immunization records

3. **Medical Entity Extraction**: Identifies and extracts:
   - Medications and dosages
   - Medical conditions/diagnoses
   - Vital signs and measurements
   - Healthcare providers
   - Organizations

4. **FHIR Transformation**: Creates appropriate FHIR R4 resources:
   - `Bundle` (document container)
   - `DocumentReference` (original document)
   - `DiagnosticReport` (for lab and imaging reports)
   - `Observation` (for vital signs and measurements)
   - `MedicationStatement` (for prescriptions)
   - `Condition` (for diagnoses)
   - `Organization` (for healthcare facilities)

5. **FHIR Validation**: Validates against US Core profiles
6. **IPFS Storage**: Uploads the FHIR bundle to IPFS
7. **Database Update**: Updates record with final CID and metadata

---

## Error Responses

**400 Bad Request:**
```json
{
  "success": false,
  "error": "Validation error: recordName is required"
}
```

**401 Unauthorized:**
```json
{
  "success": false,
  "error": "Authentication required"
}
```

**404 Not Found:**
```json
{
  "success": false,
  "error": "Job not found"
}
```

**500 Internal Server Error:**
```json
{
  "success": false,
  "error": "Internal server error"
}
```

---

## Configuration

### Environment Variables for FHIR Conversion

Add these to your `.env` file:

```bash
# Redis for job queue (optional - defaults to localhost)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=your_redis_password

# Google Cloud Vision API (optional - falls back to Tesseract)
GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
```

### Database Migration

Run the metadata column migration:

```sql
-- Add metadata column to records table
ALTER TABLE records 
ADD COLUMN IF NOT EXISTS metadata JSONB;

-- Create index on metadata for faster queries  
CREATE INDEX IF NOT EXISTS idx_records_metadata ON records USING GIN (metadata);

-- Create index on record_type for filtering
CREATE INDEX IF NOT EXISTS idx_records_type ON records (record_type);
```

---

## Example Usage

### Upload a Lab Report with FHIR Conversion

```bash
curl -X POST http://localhost:3000/api/ingest/upload \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "file=@lab_results.pdf" \
  -F "recordName=Lab Results - January 2024" \
  -F "encryptedSymmetricKey=encrypted_key_here" \
  -F "convertToFHIR=true"
```

### Check Job Status

```bash
curl -X GET http://localhost:3000/api/jobs/document-conversion/123/status \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### View Queue Dashboard

Navigate to: `http://localhost:3000/api/jobs/admin/queues`

---

## Security Considerations

1. **Authentication**: All endpoints require valid JWT tokens
2. **File Validation**: Only approved MIME types are accepted
3. **Size Limits**: Files are limited to 10MB
4. **Encryption**: All sensitive data is encrypted before storage
5. **Access Control**: Record access verified via blockchain smart contract
6. **Admin Dashboard**: Queue dashboard should be secured in production

---

## Performance Notes

- OCR processing may take 30-120 seconds depending on document complexity
- Large documents (>5MB) will take longer to process
- Google Cloud Vision API is faster but requires API credentials
- Tesseract.js is used as fallback for local OCR processing
- Job queue enables horizontal scaling of conversion workers