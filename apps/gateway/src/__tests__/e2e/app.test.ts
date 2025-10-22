import request from 'supertest';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { errorHandler } from '../../middleware/errorHandler';
// import { requestLogger } from '../../middleware/requestLogger';

// Mock services before importing anything that uses them
const mockIPFSService = {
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

const mockBlockchainService = {
  verifyAccess: jest.fn().mockResolvedValue({
    hasAccess: true,
    requesterAddress: '0x1234567890123456789012345678901234567890',
    recordOwnerAddress: '0x9876543210987654321098765432109876543210'
  }),
  getBlockNumber: jest.fn().mockResolvedValue(12345)
};

jest.mock('../../services/ipfsService', () => ({ ipfsService: mockIPFSService }));
jest.mock('../../services/blockchainService', () => ({ blockchainService: mockBlockchainService }));
jest.mock('../../services/jobQueueV2', () => ({
  jobQueueServiceV2: {
    addDocumentConversionJob: jest.fn().mockResolvedValue({ id: 'mock-job-123' }),
    getJobStatus: jest.fn().mockResolvedValue({ id: 'mock-job-123', state: 'completed' })
  }
}));

// Now import the rest
import ingestRoutes from '../../routes/ingest';
import recordsRoutes from '../../routes/records';
import { createTestUser, generateTestToken } from '../utils/testHelpers';
import { sampleIngestSmartRequest, createTestFileBuffer } from '../fixtures/sampleData';
jest.mock('../../config/database', () => ({
  createPool: jest.fn(),
  getPool: () => require('../setup').testPool
}));

const createTestApp = () => {
  const app = express();
  
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
      },
    },
  }));
  
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  
  app.get('/health', (_req, res) => {
    res.json({ 
      status: 'ok', 
      timestamp: new Date().toISOString(),
      version: '1.0.0'
    });
  });
  
  app.use('/api/ingest', ingestRoutes);
  app.use('/api/records', recordsRoutes);
  app.use(errorHandler);
  
  return app;
};

describe('FHIRBlocks Gateway Service - E2E Tests', () => {
  let app: express.Application;
  let testUser: any;
  let authToken: string;

  beforeAll(async () => {
    app = createTestApp();
  });

  beforeEach(async () => {
    testUser = await createTestUser();
    authToken = generateTestToken(testUser.id, testUser.walletAddress);
    jest.clearAllMocks();
  });

  describe('Health Check', () => {
    it('should return health status', async () => {
      const response = await request(app)
        .get('/health');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        status: 'ok',
        version: '1.0.0'
      });
      expect(response.body.timestamp).toBeDefined();
    });
  });

  describe('Authentication', () => {
    it('should reject requests without authentication', async () => {
      const response = await request(app)
        .get('/api/records');

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
      expect(response.body.error.message).toBe('Access token required');
    });

    it('should reject requests with invalid token', async () => {
      const response = await request(app)
        .get('/api/records')
        .set('Authorization', 'Bearer invalid-token');

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
      expect(response.body.error.message).toBe('Invalid access token');
    });
  });

  describe('SMART on FHIR Ingestion', () => {
    it('should successfully ingest FHIR data', async () => {
      const response = await request(app)
        .post('/api/ingest/smart')
        .set('Authorization', `Bearer ${authToken}`)
        .send(sampleIngestSmartRequest);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject({
        ipfsCid: sampleIngestSmartRequest.ipfsCid,
        name: sampleIngestSmartRequest.recordName
      });
      expect(response.body.data.recordId).toBeDefined();
      expect(response.body.data.createdAt).toBeDefined();
    });

    it('should validate required fields for SMART ingestion', async () => {
      const invalidRequest = { ...sampleIngestSmartRequest };
      delete (invalidRequest as any).fhirBundle;

      const response = await request(app)
        .post('/api/ingest/smart')
        .set('Authorization', `Bearer ${authToken}`)
        .send(invalidRequest);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error.message).toContain('Validation error');
    });
  });

  describe('File Upload Ingestion', () => {
    it('should successfully upload and ingest a file', async () => {
      const testFileContent = createTestFileBuffer('Test PDF content');
      
      const response = await request(app)
        .post('/api/ingest/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('file', testFileContent, 'test-document.pdf')
        .field('recordName', 'Test Document Upload')
        .field('encryptedSymmetricKey', 'encrypted-key-for-upload');

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject({
        name: 'Test Document Upload',
        fileSize: testFileContent.length
      });
      expect(response.body.data.recordId).toBeDefined();
      expect(response.body.data.ipfsCid).toBeDefined();
      
      expect(mockIPFSService.uploadFile).toHaveBeenCalledWith(
        expect.any(Buffer),
        'test-document.pdf'
      );
    });

    it('should reject file upload without required fields', async () => {
      const testFileContent = createTestFileBuffer();
      
      const response = await request(app)
        .post('/api/ingest/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('file', testFileContent, 'test.pdf');

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error.message).toContain('recordName and encryptedSymmetricKey are required');
    });

    it('should reject upload without file', async () => {
      const response = await request(app)
        .post('/api/ingest/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .field('recordName', 'Test')
        .field('encryptedSymmetricKey', 'key');

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error.message).toBe('No file provided');
    });
  });

  describe('Records Retrieval', () => {
    it('should return user records', async () => {
      await request(app)
        .post('/api/ingest/smart')
        .set('Authorization', `Bearer ${authToken}`)
        .send(sampleIngestSmartRequest);

      const response = await request(app)
        .get('/api/records')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBe(1);
      expect(response.body.data[0]).toMatchObject({
        ipfsCid: sampleIngestSmartRequest.ipfsCid,
        name: sampleIngestSmartRequest.recordName,
        recordType: 'fhir'
      });
    });

    it('should retrieve specific record by CID with proper access', async () => {
      await request(app)
        .post('/api/ingest/smart')
        .set('Authorization', `Bearer ${authToken}`)
        .send(sampleIngestSmartRequest);

      const response = await request(app)
        .get(`/api/records/${sampleIngestSmartRequest.ipfsCid}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('application/octet-stream');
      expect(response.headers['x-record-name']).toBe(sampleIngestSmartRequest.recordName);
      expect(response.headers['x-record-type']).toBe('fhir');
      
      expect(mockBlockchainService.verifyAccess).toHaveBeenCalledWith(
        testUser.walletAddress,
        sampleIngestSmartRequest.ipfsCid,
        testUser.walletAddress
      );
      
      expect(mockIPFSService.retrieveFile).toHaveBeenCalledWith(
        sampleIngestSmartRequest.ipfsCid
      );
    });

    it('should deny access when blockchain verification fails', async () => {
      mockBlockchainService.verifyAccess.mockResolvedValueOnce({
        hasAccess: false,
        requesterAddress: testUser.walletAddress,
        recordOwnerAddress: testUser.walletAddress
      });

      await request(app)
        .post('/api/ingest/smart')
        .set('Authorization', `Bearer ${authToken}`)
        .send(sampleIngestSmartRequest);

      const response = await request(app)
        .get(`/api/records/${sampleIngestSmartRequest.ipfsCid}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
      expect(response.body.error.message).toBe('Access denied');
    });

    it('should return 404 for non-existent record', async () => {
      const response = await request(app)
        .get('/api/records/QmNonExistentCID123')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.error.message).toBe('Record not found');
    });
  });

  describe('Full End-to-End Workflow', () => {
    it('should complete full SMART on FHIR workflow', async () => {
      const ingestResponse = await request(app)
        .post('/api/ingest/smart')
        .set('Authorization', `Bearer ${authToken}`)
        .send(sampleIngestSmartRequest);

      expect(ingestResponse.status).toBe(201);
      const recordId = ingestResponse.body.data.recordId;

      const listResponse = await request(app)
        .get('/api/records')
        .set('Authorization', `Bearer ${authToken}`);

      expect(listResponse.status).toBe(200);
      expect(listResponse.body.data).toHaveLength(1);
      expect(listResponse.body.data[0].id).toBe(recordId);

      const retrieveResponse = await request(app)
        .get(`/api/records/${sampleIngestSmartRequest.ipfsCid}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(retrieveResponse.status).toBe(200);
      expect(mockIPFSService.retrieveFile).toHaveBeenCalledWith(
        sampleIngestSmartRequest.ipfsCid
      );
    });

    it('should complete full file upload workflow', async () => {
      const testFileContent = createTestFileBuffer('Full workflow test content');
      
      const ingestResponse = await request(app)
        .post('/api/ingest/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('file', testFileContent, 'workflow-test.pdf')
        .field('recordName', 'Full Workflow Test')
        .field('encryptedSymmetricKey', 'workflow-encrypted-key');

      expect(ingestResponse.status).toBe(201);
      const recordId = ingestResponse.body.data.recordId;
      const ipfsCid = ingestResponse.body.data.ipfsCid;

      const listResponse = await request(app)
        .get('/api/records')
        .set('Authorization', `Bearer ${authToken}`);

      expect(listResponse.status).toBe(200);
      expect(listResponse.body.data).toHaveLength(1);
      expect(listResponse.body.data[0].id).toBe(recordId);
      expect(listResponse.body.data[0].recordType).toBe('document');

      const retrieveResponse = await request(app)
        .get(`/api/records/${ipfsCid}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(retrieveResponse.status).toBe(200);
      expect(retrieveResponse.headers['content-type']).toContain('application/octet-stream');
      expect(mockIPFSService.retrieveFile).toHaveBeenCalledWith(ipfsCid);
    });
  });
});