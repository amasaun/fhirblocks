import { RecordModel } from '../../models/Record';
import { ipfsService } from '../ipfsService';
import { User } from '../../types';

/**
 * Base interface for ingestion services
 */
export interface IngestionService {
  process(
    file: Express.Multer.File,
    requestData: IngestionRequestData,
    user: User
  ): Promise<IngestionResult>;
}

/**
 * Common ingestion request data
 */
export interface IngestionRequestData {
  recordName: string;
  encryptedSymmetricKey: string;
  convertToFHIR?: boolean;
}

/**
 * Ingestion result
 */
export interface IngestionResult {
  success: boolean;
  statusCode: number;
  data: {
    recordId: string;
    name: string;
    status?: string;
    jobId?: string | number;
    message?: string;
    ipfsCid?: string;
    fileSize?: number;
    createdAt: Date;
  };
}

/**
 * Base ingestion service with common functionality
 */
export abstract class BaseIngestionService implements IngestionService {
  protected recordModel: RecordModel;

  constructor() {
    this.recordModel = new RecordModel();
  }

  abstract process(
    file: Express.Multer.File,
    requestData: IngestionRequestData,
    user: User
  ): Promise<IngestionResult>;

  /**
   * Create initial record in database
   */
  protected async createRecord(
    file: Express.Multer.File,
    requestData: IngestionRequestData,
    user: User,
    ipfsCid: string = 'pending',
    recordType: string = 'document',
    metadata?: any
  ) {
    return await this.recordModel.create({
      userId: user.id,
      ipfsCid,
      encryptedSymmetricKey: requestData.encryptedSymmetricKey,
      name: requestData.recordName,
      recordType,
      originalFilename: file.originalname,
      mimeType: file.mimetype,
      fileSize: file.size,
      metadata
    });
  }

  /**
   * Create success result
   */
  protected createResult(
    record: any,
    statusCode: number = 201,
    additionalData: any = {}
  ): IngestionResult {
    return {
      success: true,
      statusCode,
      data: {
        recordId: record.id,
        name: record.name,
        createdAt: record.createdAt,
        ...additionalData
      }
    };
  }
}