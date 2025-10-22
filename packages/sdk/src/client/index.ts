/**
 * Main FHIRBlocks client
 */

import { ethers } from 'ethers';
import { getAddresses } from '@fhirblocks/contracts';
import type {
  NetworkType,
  RecordMetadata,
  RecordUploadRequest,
  AccessGrant,
  GrantAccessRequest,
  RevokeAccessRequest,
  VerifyAccessRequest,
  VerifyAccessResult,
  ApiResponse,
  PaginatedResponse
} from '@fhirblocks/types';
import { RegistryContract } from '../contracts/registry';
import { AccessControlContract } from '../contracts/access-control';

export interface FHIRBlocksConfig {
  /** Gateway API URL */
  gatewayUrl: string;
  /** Blockchain network */
  network: NetworkType;
  /** Ethers provider (optional - will create default if not provided) */
  provider?: ethers.Provider;
  /** Ethers signer (required for write operations) */
  signer?: ethers.Signer;
  /** JWT token for API authentication */
  authToken?: string;
}

/**
 * Main client for interacting with the FHIRBlocks platform
 *
 * @example
 * ```typescript
 * import { FHIRBlocksClient } from '@fhirblocks/sdk';
 *
 * const client = new FHIRBlocksClient({
 *   gatewayUrl: 'https://api.fhirblocks.io',
 *   network: 'arbitrum-sepolia',
 *   signer: mySigner
 * });
 *
 * // Upload a record
 * const record = await client.uploadRecord({
 *   file: myFile,
 *   name: 'Lab Results',
 *   resourceType: 'DiagnosticReport'
 * });
 * ```
 */
export class FHIRBlocksClient {
  private config: FHIRBlocksConfig;
  private provider: ethers.Provider;
  public registry: RegistryContract;
  public accessControl: AccessControlContract;

  constructor(config: FHIRBlocksConfig) {
    this.config = config;

    // Set up provider
    this.provider = config.provider || new ethers.JsonRpcProvider(
      this.getDefaultRpcUrl(config.network)
    );

    // Get contract addresses for this network
    const addresses = getAddresses(config.network);

    // Initialize contract wrappers
    this.registry = new RegistryContract(
      addresses.registry,
      this.provider,
      config.signer
    );

    this.accessControl = new AccessControlContract(
      addresses.accessControl,
      this.provider,
      config.signer
    );
  }

  /**
   * Set authentication token
   */
  setAuthToken(token: string): void {
    this.config.authToken = token;
  }

  /**
   * Set signer for blockchain transactions
   */
  setSigner(signer: ethers.Signer): void {
    this.config.signer = signer;
    this.registry.setSigner(signer);
    this.accessControl.setSigner(signer);
  }

  // ============================================================
  // Gateway API Methods
  // ============================================================

  /**
   * Upload a new health record
   */
  async uploadRecord(request: RecordUploadRequest): Promise<RecordMetadata> {
    const formData = new FormData();

    if (request.file) {
      formData.append('file', request.file as any);
    }
    if (request.fhirBundle) {
      formData.append('fhirBundle', JSON.stringify(request.fhirBundle));
    }
    formData.append('name', request.name);
    formData.append('resourceType', request.resourceType);
    if (request.tags) {
      formData.append('tags', JSON.stringify(request.tags));
    }

    const response = await this.apiRequest<RecordMetadata>('/api/ingest/upload', {
      method: 'POST',
      body: formData
    });

    return response.data!;
  }

  /**
   * Get list of user's records
   */
  async getRecords(page = 1, pageSize = 20): Promise<PaginatedResponse<RecordMetadata>> {
    const response = await this.apiRequest<PaginatedResponse<RecordMetadata>>(
      `/api/records?page=${page}&pageSize=${pageSize}`
    );
    return response.data!;
  }

  /**
   * Get a specific record by CID
   */
  async getRecord(cid: string): Promise<RecordMetadata> {
    const response = await this.apiRequest<RecordMetadata>(`/api/records/${cid}`);
    return response.data!;
  }

  /**
   * Get access grants for current user
   */
  async getAccessGrants(): Promise<AccessGrant[]> {
    const response = await this.apiRequest<AccessGrant[]>('/api/access/grants');
    return response.data || [];
  }

  // ============================================================
  // Blockchain Methods
  // ============================================================

  /**
   * Grant access to a record
   */
  async grantAccess(request: GrantAccessRequest): Promise<string> {
    if (!this.config.signer) {
      throw new Error('Signer required for this operation');
    }

    const tx = await this.accessControl.grantAccess(
      request.granteeAddress,
      request.cid,
      request.durationSeconds
    );

    return tx.hash;
  }

  /**
   * Revoke access to a record
   */
  async revokeAccess(request: RevokeAccessRequest): Promise<string> {
    if (!this.config.signer) {
      throw new Error('Signer required for this operation');
    }

    const tx = await this.accessControl.revokeAccess(request.grantId);
    return tx.hash;
  }

  /**
   * Verify if an address has access to a record
   */
  async verifyAccess(request: VerifyAccessRequest): Promise<VerifyAccessResult> {
    const hasAccess = await this.accessControl.verifyAccess(
      request.viewerAddress,
      request.cid
    );

    return {
      hasAccess,
      reason: hasAccess ? undefined : 'Access denied or expired'
    };
  }

  /**
   * Add a record to the blockchain registry
   */
  async addRecordToChain(cid: string): Promise<string> {
    if (!this.config.signer) {
      throw new Error('Signer required for this operation');
    }

    const tx = await this.registry.addRecord(cid);
    return tx.hash;
  }

  /**
   * Get all records for an address from the blockchain
   */
  async getRecordsFromChain(address: string): Promise<string[]> {
    return await this.registry.getRecords(address);
  }

  // ============================================================
  // Private Helper Methods
  // ============================================================

  private async apiRequest<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const url = `${this.config.gatewayUrl}${endpoint}`;

    const headers: HeadersInit = {
      ...(options.headers || {})
    };

    // Add auth token if available
    if (this.config.authToken) {
      headers['Authorization'] = `Bearer ${this.config.authToken}`;
    }

    // Don't set Content-Type for FormData
    if (!(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(url, {
      ...options,
      headers
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(error.message || `API request failed: ${response.status}`);
    }

    return await response.json();
  }

  private getDefaultRpcUrl(network: NetworkType): string {
    const urls: Record<NetworkType, string> = {
      localhost: 'http://localhost:8545',
      sepolia: 'https://sepolia.infura.io/v3/YOUR_INFURA_KEY',
      'arbitrum-sepolia': 'https://sepolia-rollup.arbitrum.io/rpc',
      'polygon-mumbai': 'https://rpc-mumbai.maticvigil.com',
      mainnet: 'https://mainnet.infura.io/v3/YOUR_INFURA_KEY'
    };

    return urls[network];
  }
}
