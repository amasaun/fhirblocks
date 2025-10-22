import { BaseIngestionService, IngestionRequestData, IngestionResult } from './IngestionService';
import { jobQueueServiceV2 } from '../jobQueueV2';
import { User } from '../../types';
import logger from '../../utils/logger';
import { DocumentConversionData } from '../pipeline/steps/OCRStep';

/**
 * FHIR conversion service for complex document processing
 * Handles file uploads that require OCR, FHIR transformation, and validation
 * 
 * Cyclomatic Complexity: ~3 (simplified from mixed concerns in controller)
 */
export class FHIRConversionService extends BaseIngestionService {
  
  async process(
    file: Express.Multer.File,
    requestData: IngestionRequestData,
    user: User
  ): Promise<IngestionResult> {

    logger.info('Processing FHIR conversion job', {
      userId: user.id,
      filename: file.originalname,
      size: file.size,
      mimeType: file.mimetype
    });

    // Create initial record with pending status
    const record = await this.createRecord(
      file,
      requestData,
      user,
      'pending',
      'fhir-document',
      {
        conversionRequested: true,
        originalMimeType: file.mimetype
      }
    );

    // Prepare conversion job data
    const conversionData: DocumentConversionData = {
      recordId: record.id,
      userId: user.id,
      fileBuffer: file.buffer,
      fileName: file.originalname,
      mimeType: file.mimetype,
      encryptedSymmetricKey: requestData.encryptedSymmetricKey
    };

    // Queue document conversion job using pipeline
    const job = await jobQueueServiceV2.addDocumentConversionJob(conversionData);

    logger.info('FHIR conversion job queued successfully', {
      recordId: record.id,
      jobId: job.id,
      userId: user.id
    });

    return this.createResult(record, 202, {
      jobId: job.id,
      status: 'processing',
      message: 'Document conversion job started'
    });
  }
}