import dotenv from 'dotenv';

dotenv.config({ path: '.env.test' });

// Mock database pool for tests since PostgreSQL may not be available in all environments
const mockPool = {
  query: jest.fn(),
  connect: jest.fn(),
  end: jest.fn()
};

// Mock the database config BEFORE any other imports
jest.mock('../config/database', () => ({
  createPool: jest.fn(),
  getPool: () => mockPool
}));

// Set up default successful mock responses
mockPool.query.mockImplementation((text: string, params?: any[]) => {
  // Mock basic responses for common queries
  if (text.includes('SELECT') && text.includes('users')) {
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
        original_filename: params?.[5] || null,
        mime_type: params?.[6] || null,
        file_size: params?.[7] || null,
        created_at: new Date(),
        updated_at: new Date()
      }]
    });
  }
  if (text.includes('CREATE') || text.includes('TRUNCATE')) {
    return Promise.resolve({ rows: [] });
  }
  return Promise.resolve({ rows: [] });
});

const testPool = mockPool as any;

beforeAll(async () => {
  // Mock setup - no actual database connection needed
  console.log('Using mocked database for tests');
});

afterAll(async () => {
  // Clean up mocks
  jest.clearAllMocks();
});

beforeEach(async () => {
  // Reset mocks before each test
  jest.clearAllMocks();
  
  // Re-setup default mock implementations
  mockPool.query.mockImplementation((text: string, params?: any[]) => {
    if (text.includes('SELECT') && text.includes('users')) {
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
          original_filename: params?.[5] || null,
          mime_type: params?.[6] || null,
          file_size: params?.[7] || null,
          created_at: new Date(),
          updated_at: new Date()
        }]
      });
    }
    return Promise.resolve({ rows: [] });
  });
});

export { testPool };