import { Response, NextFunction } from 'express';
import multer from 'multer';
import Joi from 'joi';
import { AuthenticatedRequest, IngestSmartRequest } from '../types';
import { RecordModel } from '../models/Record';
import { ipfsService } from '../services/ipfsService';
import { createError } from '../middleware/errorHandler';
import logger from '../utils/logger';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: (_req, file, cb) => {
    const allowedMimeTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/tiff',
      'application/json'
    ];
    
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(createError('Invalid file type', 400));
    }
  }
});

const smartIngestSchema = Joi.object({
  fhirBundle: Joi.object().required(),
  ipfsCid: Joi.string().required(),
  encryptedSymmetricKey: Joi.string().required(),
  recordName: Joi.string().required()
});

export const ingestSmart = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { error, value } = smartIngestSchema.validate(req.body);
    if (error) {
      throw createError(`Validation error: ${error.details[0]?.message}`, 400);
    }

    const { ipfsCid, encryptedSymmetricKey, recordName } = value as IngestSmartRequest;
    const user = req.user!;

    logger.info('Processing SMART on FHIR ingestion', {
      userId: user.id,
      recordName,
      ipfsCid
    });

    const recordModel = new RecordModel();
    const record = await recordModel.create({
      userId: user.id,
      ipfsCid,
      encryptedSymmetricKey,
      name: recordName,
      recordType: 'fhir'
    });

    logger.info('FHIR record ingested successfully', {
      recordId: record.id,
      userId: user.id,
      ipfsCid
    });

    res.status(201).json({
      success: true,
      data: {
        recordId: record.id,
        ipfsCid: record.ipfsCid,
        name: record.name,
        createdAt: record.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
};

export const ingestUpload = [
  upload.single('file'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        throw createError('No file provided', 400);
      }

      const { recordName, encryptedSymmetricKey, convertToFHIR } = req.body;
      
      if (!recordName || !encryptedSymmetricKey) {
        throw createError('recordName and encryptedSymmetricKey are required', 400);
      }

      const user = req.user!;

      logger.info('Processing file upload ingestion', {
        userId: user.id,
        filename: req.file.originalname,
        size: req.file.size,
        mimeType: req.file.mimetype,
        convertToFHIR: convertToFHIR === 'true' || convertToFHIR === true
      });

      // If conversion to FHIR is requested, add to job queue
      if (convertToFHIR === 'true' || convertToFHIR === true) {
        // Import jobQueueService dynamically to avoid circular dependency
        const { jobQueueService } = await import('../services/jobQueue');
        
        // Create initial record with placeholder CID
        const recordModel = new RecordModel();
        const record = await recordModel.create({
          userId: user.id,
          ipfsCid: 'pending_conversion',
          encryptedSymmetricKey,
          name: recordName,
          recordType: 'document',
          originalFilename: req.file.originalname,
          mimeType: req.file.mimetype,
          fileSize: req.file.size,
          metadata: {
            status: 'processing',
            convertToFHIR: true
          }
        });

        // Add conversion job to queue
        const job = await jobQueueService.addDocumentConversionJob({
          recordId: record.id,
          userId: user.id,
          fileBuffer: req.file.buffer,
          mimeType: req.file.mimetype,
          fileName: req.file.originalname,
          encryptedSymmetricKey
        });

        logger.info('Document conversion job queued', {
          recordId: record.id,
          userId: user.id,
          jobId: job.id
        });

        res.status(202).json({
          success: true,
          data: {
            recordId: record.id,
            name: record.name,
            status: 'processing',
            jobId: job.id,
            message: 'Document queued for FHIR conversion. Check status using the job ID.',
            createdAt: record.createdAt
          }
        });
      } else {
        // Original flow - just upload to IPFS without conversion
        const uploadResult = await ipfsService.uploadFile(
          req.file.buffer,
          req.file.originalname
        );

        const recordModel = new RecordModel();
        const record = await recordModel.create({
          userId: user.id,
          ipfsCid: uploadResult.cid,
          encryptedSymmetricKey,
          name: recordName,
          recordType: 'document',
          originalFilename: req.file.originalname,
          mimeType: req.file.mimetype,
          fileSize: req.file.size
        });

        logger.info('File uploaded and record created successfully', {
          recordId: record.id,
          userId: user.id,
          ipfsCid: uploadResult.cid
        });

        res.status(201).json({
          success: true,
          data: {
            recordId: record.id,
            ipfsCid: record.ipfsCid,
            name: record.name,
            fileSize: record.fileSize,
            createdAt: record.createdAt
          }
        });
      }
    } catch (error) {
      next(error);
    }
  }
];