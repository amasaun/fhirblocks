/**
 * Access control types
 */

/**
 * Access grant details
 */
export interface AccessGrant {
  /** Unique grant ID */
  grantId: string;
  /** Address of the person granting access (patient) */
  grantor: string;
  /** Address of the person receiving access (doctor, institution) */
  grantee: string;
  /** IPFS CID of the record being shared */
  cid: string;
  /** Expiration timestamp (Unix timestamp in seconds) */
  expirationTimestamp: number;
  /** Whether the grant is active */
  active: boolean;
  /** When the grant was created */
  createdAt: Date;
}

/**
 * Request to grant access
 */
export interface GrantAccessRequest {
  /** Address to grant access to */
  granteeAddress: string;
  /** CID of the record to share */
  cid: string;
  /** Duration in seconds */
  durationSeconds: number;
}

/**
 * Request to revoke access
 */
export interface RevokeAccessRequest {
  /** Grant ID to revoke */
  grantId: string;
}

/**
 * Access verification request
 */
export interface VerifyAccessRequest {
  /** Address trying to access */
  viewerAddress: string;
  /** CID they're trying to access */
  cid: string;
}

/**
 * Access verification result
 */
export interface VerifyAccessResult {
  /** Whether access is granted */
  hasAccess: boolean;
  /** Grant details if access is granted */
  grant?: AccessGrant;
  /** Reason if access is denied */
  reason?: string;
}
