import jwt from 'jsonwebtoken';
import { User } from '../../types';
import { testPool } from '../setup';

export const createTestUser = async (walletAddress = '0x1234567890123456789012345678901234567890'): Promise<User> => {
  const result = await testPool.query(
    'INSERT INTO users (wallet_address, email) VALUES ($1, $2) RETURNING *',
    [walletAddress, 'test@example.com']
  );
  
  const row = result.rows[0];
  return {
    id: row.id,
    walletAddress: row.wallet_address,
    email: row.email,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
};

export const generateTestToken = (userId: string, walletAddress: string): string => {
  return jwt.sign(
    { userId, walletAddress },
    process.env['JWT_SECRET']!,
    { expiresIn: '1h' }
  );
};

export const createTestRecord = async (userId: string, overrides: any = {}) => {
  const defaultData = {
    ipfsCid: 'QmTestCid123456789',
    encryptedSymmetricKey: 'encrypted-key-data',
    name: 'Test Record',
    recordType: 'fhir',
    originalFilename: null,
    mimeType: null,
    fileSize: null
  };

  const data = { ...defaultData, ...overrides };
  
  const result = await testPool.query(`
    INSERT INTO records (
      user_id, ipfs_cid, encrypted_symmetric_key, name, 
      record_type, original_filename, mime_type, file_size
    ) 
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
    RETURNING *
  `, [
    userId,
    data.ipfsCid,
    data.encryptedSymmetricKey,
    data.name,
    data.recordType,
    data.originalFilename,
    data.mimeType,
    data.fileSize
  ]);

  return result.rows[0];
};

export const mockIPFSService = {
  uploadFile: jest.fn().mockResolvedValue({
    cid: 'QmMockUploadedFile123',
    size: 1024
  }),
  uploadJson: jest.fn().mockResolvedValue({
    cid: 'QmMockUploadedJson456',
    size: 512
  }),
  retrieveFile: jest.fn().mockResolvedValue(Buffer.from('mock file content'))
};

export const mockBlockchainService = {
  verifyAccess: jest.fn().mockResolvedValue({
    hasAccess: true,
    requesterAddress: '0x1234567890123456789012345678901234567890',
    recordOwnerAddress: '0x9876543210987654321098765432109876543210'
  }),
  getBlockNumber: jest.fn().mockResolvedValue(12345)
};