const express = require('express');
const cors = require('cors');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Mock health records endpoint
app.get('/api/health-records/:userId', (req, res) => {
  console.log(`GET /api/health-records/${req.params.userId}`);
  
  // Return mock health records with proper structure
  res.json({
    success: true,
    data: [
      {
        id: '1',
        userId: req.params.userId,
        blockchainTxHash: '0x123...abc',
        ipfsHash: 'QmHash123...',
        encryptedData: 'mock-encrypted-data-1',
        encryptedSymmetricKey: 'mock-encrypted-key-1',
        metadata: {
          resourceType: 'DiagnosticReport',
          title: 'Complete Blood Count',
          source: 'City Hospital',
          date: '2024-08-15T10:30:00Z',
          category: 'Laboratory',
          summary: 'All blood values within normal range'
        },
        createdAt: '2024-08-15T10:30:00Z',
        updatedAt: '2024-08-15T10:30:00Z'
      },
      {
        id: '2',
        userId: req.params.userId,
        blockchainTxHash: '0x456...def',
        ipfsHash: 'QmHash456...',
        encryptedData: 'mock-encrypted-data-2', 
        encryptedSymmetricKey: 'mock-encrypted-key-2',
        metadata: {
          resourceType: 'ImagingStudy',
          title: 'Chest X-Ray',
          source: 'Imaging Center',
          date: '2024-07-22T14:15:00Z',
          category: 'Radiology',
          summary: 'Clear lungs, no abnormalities detected'
        },
        createdAt: '2024-07-22T14:15:00Z',
        updatedAt: '2024-07-22T14:15:00Z'
      }
    ]
  });
});

// Mock user verification endpoint
app.post('/api/auth/verify', (req, res) => {
  console.log('POST /api/auth/verify', req.body);
  
  res.json({
    success: true,
    message: 'User verified successfully'
  });
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', service: 'FHIRBlocks Gateway (Simple)' });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Simple FHIRBlocks Gateway running on http://localhost:${PORT}`);
  console.log(`📊 Health check available at http://localhost:${PORT}/health`);
});