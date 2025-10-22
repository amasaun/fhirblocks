import { PipelineStep, PipelineContext } from '../JobPipeline';
import { RecordModel } from '../../../models/Record';
import { IPFSUploadData } from './IPFSUploadStep';

/**
 * Final pipeline data after database update
 */
export interface CompletedConversionData extends IPFSUploadData {
  recordUpdated?: boolean;
}

/**
 * Database update pipeline step
 * Updates record with final IPFS CID and metadata
 * 
 * Cyclomatic Complexity: ~2 (isolated responsibility)
 */
export class DatabaseUpdateStep implements PipelineStep<IPFSUploadData, CompletedConversionData> {
  readonly name = 'Database Update';
  readonly expectedDuration = 20; // 20% of total pipeline

  async execute(
    data: IPFSUploadData,
    context: PipelineContext
  ): Promise<CompletedConversionData> {
    
    if (!data.ipfsCid) {
      throw new Error('No IPFS CID available for database update');
    }

    // Update database record with final data
    const recordModel = new RecordModel();
    await recordModel.update(data.recordId, {
      ipfsCid: data.ipfsCid,
      recordType: 'fhir',
      metadata: {
        documentType: data.documentType,
        extractedEntities: data.extractedEntities,
        ocrConfidence: data.ocrConfidence,
        validationResult: data.validationResult
      }
    });

    // Mark update as completed
    return {
      ...data,
      recordUpdated: true
    };
  }
}