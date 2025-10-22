import { BaseIngestionService, IngestionRequestData, IngestionResult } from './IngestionService';
import { ipfsService } from '../ipfsService';
import { User } from '../../types';
import logger from '../../utils/logger';

/**
 * Direct upload service (no FHIR conversion)
 * Handles simple file uploads to IPFS without processing
 * 
 * Cyclomatic Complexity: ~2 (simplified from mixed concerns in controller)
 */
export class DirectUploadService extends BaseIngestionService {
  
  async process(
    file: Express.Multer.File,
    requestData: IngestionRequestData,
    user: User
  ): Promise<IngestionResult> {

    logger.info('Processing direct upload', {
      userId: user.id,
      filename: file.originalname,
      size: file.size,
      mimeType: file.mimetype
    });

    // Upload file directly to IPFS
    const uploadResult = await ipfsService.uploadFile(
      file.buffer,
      file.originalname
    );

    // Create database record
    const record = await this.createRecord(
      file,
      requestData,
      user,
      uploadResult.cid,
      'document'
    );

    logger.info('Direct upload completed successfully', {
      recordId: record.id,
      userId: user.id,
      ipfsCid: uploadResult.cid
    });

    return this.createResult(record, 201, {
      ipfsCid: uploadResult.cid,
      fileSize: file.size
    });
  }
}