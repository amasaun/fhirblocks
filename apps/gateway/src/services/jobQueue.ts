import Bull from 'bull';
import { createBullBoard } from '@bull-board/api';
import { BullAdapter } from '@bull-board/api/bullAdapter';
import { ExpressAdapter } from '@bull-board/express';
import config from '../config';
import logger from '../utils/logger';
import { ocrService } from './ocrService';
import { fhirTransformer } from './fhirTransformer';
import { fhirValidator } from './fhirValidator';
import { ipfsService } from './ipfsService';
import { RecordModel } from '../models/Record';

export enum JobType {
  DOCUMENT_CONVERSION = 'document_conversion',
  FHIR_VALIDATION = 'fhir_validation',
  IPFS_UPLOAD = 'ipfs_upload'
}

export interface DocumentConversionJob {
  type: JobType.DOCUMENT_CONVERSION;
  data: {
    recordId: string;
    userId: string;
    fileBuffer: Buffer;
    mimeType: string;
    fileName: string;
    encryptedSymmetricKey: string;
  };
}

export interface FHIRValidationJob {
  type: JobType.FHIR_VALIDATION;
  data: {
    recordId: string;
    bundle: any;
  };
}

export interface IPFSUploadJob {
  type: JobType.IPFS_UPLOAD;
  data: {
    recordId: string;
    content: any;
    fileName: string;
  };
}

type JobData = DocumentConversionJob | FHIRValidationJob | IPFSUploadJob;

class JobQueueService {
  private conversionQueue: Bull.Queue;
  private validationQueue: Bull.Queue;
  private uploadQueue: Bull.Queue;
  private serverAdapter: ExpressAdapter;

  constructor() {
    const redisConfig = {
      host: config.redisHost || 'localhost',
      port: config.redisPort || 6379,
      password: config.redisPassword
    };

    // Initialize queues
    this.conversionQueue = new Bull('document-conversion', { redis: redisConfig });
    this.validationQueue = new Bull('fhir-validation', { redis: redisConfig });
    this.uploadQueue = new Bull('ipfs-upload', { redis: redisConfig });

    // Setup Bull Board for monitoring
    this.serverAdapter = new ExpressAdapter();
    this.serverAdapter.setBasePath('/admin/queues');

    createBullBoard({
      queues: [
        new BullAdapter(this.conversionQueue),
        new BullAdapter(this.validationQueue),
        new BullAdapter(this.uploadQueue)
      ],
      serverAdapter: this.serverAdapter
    });

    // Register job processors
    this.registerProcessors();

    logger.info('Job queue service initialized');
  }

  /**
   * Get Express router for Bull Board UI
   */
  getRouter() {
    return this.serverAdapter.getRouter();
  }

  /**
   * Register job processors
   */
  private registerProcessors() {
    // Document conversion processor
    this.conversionQueue.process(async (job) => {
      const { recordId, userId, fileBuffer, mimeType, fileName, encryptedSymmetricKey } = job.data;
      
      logger.info('Processing document conversion job', { 
        jobId: job.id, 
        recordId, 
        mimeType 
      });

      try {
        // Step 1: Extract text from document
        job.progress(10);
        const ocrResult = await ocrService.extractText(fileBuffer, mimeType);
        
        if (!ocrResult.text || ocrResult.text.trim().length === 0) {
          throw new Error('No text could be extracted from document');
        }

        // Step 2: Transform to FHIR
        job.progress(40);
        const transformResult = await fhirTransformer.transformToFHIR(
          ocrResult.text,
          {
            fileName,
            mimeType,
            uploadDate: new Date(),
            patientId: userId
          }
        );

        // Step 3: Validate FHIR bundle
        job.progress(60);
        const validationResult = await fhirValidator.validateAgainstUSCore(transformResult.bundle);
        
        if (!validationResult.valid) {
          logger.warn('FHIR validation failed, continuing with warnings', {
            errors: validationResult.errors,
            warnings: validationResult.warnings
          });
        }

        // Step 4: Upload FHIR bundle to IPFS
        job.progress(80);
        const ipfsResult = await ipfsService.uploadJSON(
          transformResult.bundle,
          `${fileName}_fhir.json`
        );

        // Step 5: Update database record
        job.progress(90);
        const recordModel = new RecordModel();
        await recordModel.update(recordId, {
          ipfsCid: ipfsResult.cid,
          recordType: 'fhir',
          metadata: {
            documentType: transformResult.documentType,
            extractedEntities: transformResult.extractedEntities,
            ocrConfidence: ocrResult.confidence,
            validationResult: {
              valid: validationResult.valid,
              errorCount: validationResult.errors.length,
              warningCount: validationResult.warnings.length
            }
          }
        });

        job.progress(100);
        logger.info('Document conversion completed successfully', {
          jobId: job.id,
          recordId,
          ipfsCid: ipfsResult.cid
        });

        return {
          success: true,
          recordId,
          ipfsCid: ipfsResult.cid,
          documentType: transformResult.documentType,
          validationResult
        };

      } catch (error) {
        logger.error('Document conversion job failed', {
          jobId: job.id,
          recordId,
          error
        });
        throw error;
      }
    });

    // FHIR validation processor
    this.validationQueue.process(async (job) => {
      const { recordId, bundle } = job.data;
      
      logger.info('Processing FHIR validation job', { 
        jobId: job.id, 
        recordId 
      });

      try {
        const validationResult = await fhirValidator.validateAgainstUSCore(bundle);
        
        // Update record with validation results
        const recordModel = new RecordModel();
        await recordModel.update(recordId, {
          metadata: {
            validationResult: {
              valid: validationResult.valid,
              errors: validationResult.errors,
              warnings: validationResult.warnings,
              validatedAt: new Date().toISOString()
            }
          }
        });

        return validationResult;
      } catch (error) {
        logger.error('FHIR validation job failed', {
          jobId: job.id,
          recordId,
          error
        });
        throw error;
      }
    });

    // IPFS upload processor
    this.uploadQueue.process(async (job) => {
      const { recordId, content, fileName } = job.data;
      
      logger.info('Processing IPFS upload job', { 
        jobId: job.id, 
        recordId 
      });

      try {
        const uploadResult = await ipfsService.uploadJSON(content, fileName);
        
        // Update record with IPFS CID
        const recordModel = new RecordModel();
        await recordModel.update(recordId, {
          ipfsCid: uploadResult.cid
        });

        return uploadResult;
      } catch (error) {
        logger.error('IPFS upload job failed', {
          jobId: job.id,
          recordId,
          error
        });
        throw error;
      }
    });
  }

  /**
   * Add a document conversion job to the queue
   */
  async addDocumentConversionJob(data: DocumentConversionJob['data']): Promise<Bull.Job> {
    const job = await this.conversionQueue.add(data, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000
      },
      removeOnComplete: 100, // Keep last 100 completed jobs
      removeOnFail: 500 // Keep last 500 failed jobs
    });

    logger.info('Document conversion job added to queue', {
      jobId: job.id,
      recordId: data.recordId
    });

    return job;
  }

  /**
   * Add a FHIR validation job to the queue
   */
  async addFHIRValidationJob(data: FHIRValidationJob['data']): Promise<Bull.Job> {
    const job = await this.validationQueue.add(data, {
      attempts: 2,
      backoff: {
        type: 'fixed',
        delay: 1000
      }
    });

    logger.info('FHIR validation job added to queue', {
      jobId: job.id,
      recordId: data.recordId
    });

    return job;
  }

  /**
   * Add an IPFS upload job to the queue
   */
  async addIPFSUploadJob(data: IPFSUploadJob['data']): Promise<Bull.Job> {
    const job = await this.uploadQueue.add(data, {
      attempts: 5,
      backoff: {
        type: 'exponential',
        delay: 3000
      }
    });

    logger.info('IPFS upload job added to queue', {
      jobId: job.id,
      recordId: data.recordId
    });

    return job;
  }

  /**
   * Get job status
   */
  async getJobStatus(queueName: string, jobId: string): Promise<any> {
    let queue: Bull.Queue;
    
    switch (queueName) {
      case 'document-conversion':
        queue = this.conversionQueue;
        break;
      case 'fhir-validation':
        queue = this.validationQueue;
        break;
      case 'ipfs-upload':
        queue = this.uploadQueue;
        break;
      default:
        throw new Error(`Unknown queue: ${queueName}`);
    }

    const job = await queue.getJob(jobId);
    if (!job) {
      return null;
    }

    return {
      id: job.id,
      name: job.name,
      data: job.data,
      progress: job.progress(),
      attemptsMade: job.attemptsMade,
      failedReason: job.failedReason,
      finishedOn: job.finishedOn,
      processedOn: job.processedOn,
      state: await job.getState()
    };
  }

  /**
   * Clean up old jobs
   */
  async cleanOldJobs(gracePeriod: number = 24 * 60 * 60 * 1000): Promise<void> {
    const queues = [this.conversionQueue, this.validationQueue, this.uploadQueue];
    
    for (const queue of queues) {
      await queue.clean(gracePeriod, 'completed');
      await queue.clean(gracePeriod * 7, 'failed'); // Keep failed jobs longer for debugging
    }

    logger.info('Old jobs cleaned from queues');
  }

  /**
   * Gracefully shutdown queues
   */
  async shutdown(): Promise<void> {
    await Promise.all([
      this.conversionQueue.close(),
      this.validationQueue.close(),
      this.uploadQueue.close()
    ]);

    logger.info('Job queues shut down gracefully');
  }
}

export const jobQueueService = new JobQueueService();