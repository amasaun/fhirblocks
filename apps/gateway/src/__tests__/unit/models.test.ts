// Mock database before importing models
const mockQuery = jest.fn().mockImplementation((text: string, params?: any[]) => {
  if (text.includes('SELECT') && text.includes('users')) {
    if (params && params[0] === '0x1234567890123456789012345678901234567890') {
      return Promise.resolve({
        rows: [{
          id: 'mock-user-id',
          wallet_address: '0x1234567890123456789012345678901234567890',
          email: 'test@example.com',
          created_at: new Date(),
          updated_at: new Date()
        }]
      });
    }
    return Promise.resolve({ rows: [] });
  }
  if (text.includes('SELECT') && text.includes('records')) {
    return Promise.resolve({ rows: [] });
  }
  if (text.includes('INSERT INTO users')) {
    return Promise.resolve({
      rows: [{
        id: 'mock-user-id',
        wallet_address: params?.[0] || '0x1234567890123456789012345678901234567890',
        email: params?.[1] || 'test@example.com',
        created_at: new Date(),
        updated_at: new Date()
      }]
    });
  }
  if (text.includes('INSERT INTO records')) {
    return Promise.resolve({
      rows: [{
        id: 'mock-record-id',
        user_id: params?.[0] || 'mock-user-id',
        ipfs_cid: params?.[1] || 'QmMockCid123',
        encrypted_symmetric_key: params?.[2] || 'mock-encrypted-key',
        name: params?.[3] || 'Mock Record',
        record_type: params?.[4] || 'fhir',
        original_filename: params?.[5] || 'test.pdf',
        mime_type: params?.[6] || 'application/pdf',
        file_size: params?.[7] || 1024,
        created_at: new Date(),
        updated_at: new Date()
      }]
    });
  }
  return Promise.resolve({ rows: [] });
});

jest.mock('../../config/database', () => ({
  getPool: () => ({
    query: mockQuery
  })
}));

import { UserModel } from '../../models/User';
import { RecordModel } from '../../models/Record';

describe('Database Models', () => {
  let mockPool: any;
  
  beforeEach(() => {
    const { getPool } = require('../../config/database');
    mockPool = getPool();
    jest.clearAllMocks();
  });

  describe('UserModel', () => {
    let userModel: UserModel;

    beforeEach(() => {
      userModel = new UserModel();
    });

    describe('findByWalletAddress', () => {
      it('should return user when found', async () => {
        const mockUser = {
          id: 'test-id',
          wallet_address: '0x1234567890123456789012345678901234567890',
          email: 'test@example.com',
          created_at: new Date(),
          updated_at: new Date()
        };

        mockPool.query.mockResolvedValueOnce({
          rows: [mockUser]
        });

        const result = await userModel.findByWalletAddress(mockUser.wallet_address);

        expect(mockPool.query).toHaveBeenCalledWith(
          'SELECT * FROM users WHERE wallet_address = $1',
          [mockUser.wallet_address]
        );
        expect(result).toEqual({
          id: mockUser.id,
          walletAddress: mockUser.wallet_address,
          email: mockUser.email,
          createdAt: mockUser.created_at,
          updatedAt: mockUser.updated_at
        });
      });

      it('should return null when user not found', async () => {
        mockPool.query.mockResolvedValueOnce({
          rows: []
        });

        const result = await userModel.findByWalletAddress('0x1234567890123456789012345678901234567890');

        expect(result).toBeNull();
      });
    });

    describe('create', () => {
      it('should create and return new user', async () => {
        const walletAddress = '0x1234567890123456789012345678901234567890';
        const email = 'test@example.com';
        const mockUser = {
          id: 'new-user-id',
          wallet_address: walletAddress,
          email,
          created_at: new Date(),
          updated_at: new Date()
        };

        mockPool.query.mockResolvedValueOnce({
          rows: [mockUser]
        });

        const result = await userModel.create(walletAddress, email);

        expect(mockPool.query).toHaveBeenCalledWith(
          expect.stringContaining('INSERT INTO users'),
          [walletAddress, email]
        );
        expect(result).toEqual({
          id: mockUser.id,
          walletAddress: mockUser.wallet_address,
          email: mockUser.email,
          createdAt: mockUser.created_at,
          updatedAt: mockUser.updated_at
        });
      });
    });
  });

  describe('RecordModel', () => {
    let recordModel: RecordModel;

    beforeEach(() => {
      recordModel = new RecordModel();
    });

    describe('create', () => {
      it('should create and return new record', async () => {
        const recordData = {
          userId: 'user-id',
          ipfsCid: 'QmTestCid123',
          encryptedSymmetricKey: 'encrypted-key',
          name: 'Test Record',
          recordType: 'fhir' as const,
          originalFilename: 'test.pdf',
          mimeType: 'application/pdf',
          fileSize: 1024
        };

        const mockRecord = {
          id: 'record-id',
          user_id: recordData.userId,
          ipfs_cid: recordData.ipfsCid,
          encrypted_symmetric_key: recordData.encryptedSymmetricKey,
          name: recordData.name,
          record_type: recordData.recordType,
          original_filename: null,
          mime_type: null,
          file_size: null,
          created_at: new Date(),
          updated_at: new Date()
        };

        mockPool.query.mockResolvedValueOnce({
          rows: [mockRecord]
        });

        const result = await recordModel.create(recordData);

        expect(mockPool.query).toHaveBeenCalledWith(
          expect.stringContaining('INSERT INTO records'),
          expect.arrayContaining([
            recordData.userId,
            recordData.ipfsCid,
            recordData.encryptedSymmetricKey,
            recordData.name,
            recordData.recordType
          ])
        );

        expect(result).toEqual({
          id: mockRecord.id,
          userId: mockRecord.user_id,
          ipfsCid: mockRecord.ipfs_cid,
          encryptedSymmetricKey: mockRecord.encrypted_symmetric_key,
          name: mockRecord.name,
          recordType: mockRecord.record_type,
          originalFilename: mockRecord.original_filename,
          mimeType: mockRecord.mime_type,
          fileSize: mockRecord.file_size,
          createdAt: mockRecord.created_at,
          updatedAt: mockRecord.updated_at
        });
      });
    });

    describe('findByUserId', () => {
      it('should return user records', async () => {
        const userId = 'test-user-id';
        const mockRecords = [
          {
            id: 'record-1',
            user_id: userId,
            ipfs_cid: 'QmTestCid1',
            encrypted_symmetric_key: 'key1',
            name: 'Record 1',
            record_type: 'fhir',
            original_filename: null,
            mime_type: null,
            file_size: null,
            created_at: new Date(),
            updated_at: new Date()
          }
        ];

        mockPool.query.mockResolvedValueOnce({
          rows: mockRecords
        });

        const result = await recordModel.findByUserId(userId);

        expect(mockPool.query).toHaveBeenCalledWith(
          expect.stringContaining('SELECT * FROM records'),
          [userId]
        );
        expect(result).toHaveLength(1);
        expect(result[0]).toEqual({
          id: mockRecords[0]!.id,
          userId: mockRecords[0]!.user_id,
          ipfsCid: mockRecords[0]!.ipfs_cid,
          encryptedSymmetricKey: mockRecords[0]!.encrypted_symmetric_key,
          name: mockRecords[0]!.name,
          recordType: mockRecords[0]!.record_type,
          originalFilename: mockRecords[0]!.original_filename,
          mimeType: mockRecords[0]!.mime_type,
          fileSize: mockRecords[0]!.file_size,
          createdAt: mockRecords[0]!.created_at,
          updatedAt: mockRecords[0]!.updated_at
        });
      });
    });
  });
});