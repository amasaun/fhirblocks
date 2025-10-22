/**
 * Health record types
 */

import { SupportedFHIRResourceType } from './fhir';

/**
 * Encrypted health record data
 */
export interface EncryptedRecord {
  /** Encrypted FHIR data */
  encryptedData: string;
  /** Symmetric key encrypted with user's public key */
  encryptedSymmetricKey: string;
  /** Initialization vector for AES encryption */
  iv: string;
}

/**
 * Record metadata stored in database and blockchain
 */
export interface RecordMetadata {
  /** IPFS CID of the encrypted record */
  cid: string;
  /** User-friendly name for the record */
  name: string;
  /** Type of FHIR resource */
  resourceType: SupportedFHIRResourceType;
  /** Date the record was created */
  createdAt: Date;
  /** Owner's wallet address */
  owner: string;
  /** Encrypted symmetric key (encrypted with user's public key) */
  encryptedSymmetricKey: string;
  /** Optional tags for categorization */
  tags?: string[];
}

/**
 * Record upload request
 */
export interface RecordUploadRequest {
  /** File to upload (for unstructured data) */
  file?: File | Buffer;
  /** FHIR bundle (for structured data) */
  fhirBundle?: any;
  /** User-friendly name */
  name: string;
  /** Resource type */
  resourceType: SupportedFHIRResourceType;
  /** Tags */
  tags?: string[];
}

/**
 * Record ingestion status
 */
export enum IngestionStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed'
}

/**
 * Record ingestion job
 */
export interface IngestionJob {
  id: string;
  status: IngestionStatus;
  recordId?: string;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}
