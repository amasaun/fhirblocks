/**
 * React hooks for FHIRBlocks (optional)
 * Only imported if React is available
 */

import { useState, useEffect, useCallback } from 'react';
import type { FHIRBlocksClient } from '../client';
import type {
  RecordMetadata,
  AccessGrant,
  RecordUploadRequest,
  GrantAccessRequest
} from '@fhirblocks/types';

/**
 * Hook to fetch user's records
 */
export function useFHIRBlocksRecords(client: FHIRBlocksClient, page = 1, pageSize = 20) {
  const [records, setRecords] = useState<RecordMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const fetchRecords = useCallback(async () => {
    try {
      setLoading(true);
      const response = await client.getRecords(page, pageSize);
      setRecords(response.items);
      setHasMore(response.hasMore);
      setError(null);
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  }, [client, page, pageSize]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  return { records, loading, error, hasMore, refetch: fetchRecords };
}

/**
 * Hook to upload a record
 */
export function useUploadRecord(client: FHIRBlocksClient) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const upload = useCallback(
    async (request: RecordUploadRequest): Promise<RecordMetadata | null> => {
      try {
        setUploading(true);
        setError(null);
        const record = await client.uploadRecord(request);
        return record;
      } catch (err) {
        setError(err as Error);
        return null;
      } finally {
        setUploading(false);
      }
    },
    [client]
  );

  return { upload, uploading, error };
}

/**
 * Hook to fetch access grants
 */
export function useAccessGrants(client: FHIRBlocksClient) {
  const [grants, setGrants] = useState<AccessGrant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchGrants = useCallback(async () => {
    try {
      setLoading(true);
      const response = await client.getAccessGrants();
      setGrants(response);
      setError(null);
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    fetchGrants();
  }, [fetchGrants]);

  return { grants, loading, error, refetch: fetchGrants };
}

/**
 * Hook to grant access to a record
 */
export function useGrantAccess(client: FHIRBlocksClient) {
  const [granting, setGranting] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);

  const grant = useCallback(
    async (request: GrantAccessRequest): Promise<string | null> => {
      try {
        setGranting(true);
        setError(null);
        const hash = await client.grantAccess(request);
        setTxHash(hash);
        return hash;
      } catch (err) {
        setError(err as Error);
        return null;
      } finally {
        setGranting(false);
      }
    },
    [client]
  );

  return { grant, granting, error, txHash };
}

/**
 * Hook to revoke access to a record
 */
export function useRevokeAccess(client: FHIRBlocksClient) {
  const [revoking, setRevoking] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);

  const revoke = useCallback(
    async (grantId: string): Promise<string | null> => {
      try {
        setRevoking(true);
        setError(null);
        const hash = await client.revokeAccess({ grantId });
        setTxHash(hash);
        return hash;
      } catch (err) {
        setError(err as Error);
        return null;
      } finally {
        setRevoking(false);
      }
    },
    [client]
  );

  return { revoke, revoking, error, txHash };
}
