/**
 * API request/response types
 */

import { RecordMetadata, IngestionJob } from './records';
import { AccessGrant } from './access';

/**
 * Standard API response wrapper
 */
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
}

/**
 * Paginated API response
 */
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

/**
 * Authentication response
 */
export interface AuthResponse {
  token: string;
  expiresAt: number;
  user: {
    address: string;
    createdAt: Date;
  };
}

/**
 * Record list response
 */
export type RecordsListResponse = ApiResponse<PaginatedResponse<RecordMetadata>>;

/**
 * Record upload response
 */
export interface RecordUploadResponse {
  /** Record metadata */
  record: RecordMetadata;
  /** Ingestion job (for async processing) */
  job?: IngestionJob;
  /** Transaction hash (if record was added to blockchain) */
  txHash?: string;
}

/**
 * Access grants list response
 */
export type AccessGrantsListResponse = ApiResponse<AccessGrant[]>;

/**
 * Network configuration
 */
export type NetworkType = 'localhost' | 'sepolia' | 'arbitrum-sepolia' | 'polygon-mumbai' | 'mainnet';

/**
 * Contract addresses for a specific network
 */
export interface ContractAddresses {
  registry: string;
  accessControl: string;
}

/**
 * Platform configuration
 */
export interface PlatformConfig {
  /** Gateway API URL */
  gatewayUrl: string;
  /** Blockchain network */
  network: NetworkType;
  /** Contract addresses */
  contracts: ContractAddresses;
  /** IPFS gateway URL */
  ipfsGatewayUrl?: string;
}
