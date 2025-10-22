import jwt from 'jsonwebtoken';

// Mock database before other imports
const mockQuery = jest.fn().mockImplementation((text: string, params?: any[]) => {
  if (text.includes('SELECT') && text.includes('users')) {
    if (params && params[0] === 'mock-user-id') {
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
  return Promise.resolve({ rows: [] });
});

jest.mock('../../config/database', () => ({
  getPool: () => ({
    query: mockQuery
  })
}));

import { authenticate, generateToken } from '../../middleware/auth';
import { createTestUser, generateTestToken } from '../utils/testHelpers';
import { AuthenticatedRequest } from '../../types';
// import { createError } from '../../middleware/errorHandler';

describe('Authentication Middleware', () => {
  describe('generateToken', () => {
    it('should generate a valid JWT token', () => {
      const userId = 'test-user-id';
      const walletAddress = '0x1234567890123456789012345678901234567890';
      
      const token = generateToken(userId, walletAddress);
      
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      
      const decoded = jwt.verify(token, process.env['JWT_SECRET']!) as any;
      expect(decoded.userId).toBe(userId);
      expect(decoded.walletAddress).toBe(walletAddress);
    });
  });

  describe('authenticate middleware', () => {
    let mockRequest: Partial<AuthenticatedRequest>;
    let mockResponse: any;
    let mockNext: jest.Mock;

    beforeEach(() => {
      mockRequest = {
        headers: {}
      };
      mockResponse = {};
      mockNext = jest.fn();
    });

    it('should reject requests without authorization header', async () => {
      await authenticate(mockRequest as AuthenticatedRequest, mockResponse, mockNext);
      
      expect(mockNext).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Access token required',
          statusCode: 401
        })
      );
    });

    it('should reject requests with invalid token format', async () => {
      mockRequest.headers = {
        authorization: 'InvalidFormat token'
      };
      
      await authenticate(mockRequest as AuthenticatedRequest, mockResponse, mockNext);
      
      expect(mockNext).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Access token required',
          statusCode: 401
        })
      );
    });

    it('should reject requests with invalid JWT token', async () => {
      mockRequest.headers = {
        authorization: 'Bearer invalid.jwt.token'
      };
      
      await authenticate(mockRequest as AuthenticatedRequest, mockResponse, mockNext);
      
      expect(mockNext).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Invalid access token',
          statusCode: 401
        })
      );
    });

    it('should authenticate valid requests with proper token', async () => {
      const testUser = await createTestUser();
      const token = generateTestToken(testUser.id, testUser.walletAddress);
      
      mockRequest.headers = {
        authorization: `Bearer ${token}`
      };

      jest.doMock('../../models/User', () => ({
        UserModel: jest.fn().mockImplementation(() => ({
          findById: jest.fn().mockResolvedValue(testUser)
        }))
      }));

      await authenticate(mockRequest as AuthenticatedRequest, mockResponse, mockNext);
      
      expect(mockRequest.user).toMatchObject({
        id: testUser.id,
        email: testUser.email,
        walletAddress: testUser.walletAddress
      });
      expect(mockNext).toHaveBeenCalledWith();
    });
  });
});