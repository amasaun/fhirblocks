import { PipelineStep, PipelineContext } from '../JobPipeline';
import { ocrService } from '../../ocrService';

/**
 * Document conversion job data structure
 */
export interface DocumentConversionData {
  recordId: string;
  userId: string;
  fileBuffer: Buffer;
  mimeType: string;
  fileName: string;
  encryptedSymmetricKey: string;
  // Added by this step:
  extractedText?: string;
  ocrConfidence?: number;
}

/**
 * OCR processing pipeline step
 * Extracts text from documents using OCR service
 * 
 * Cyclomatic Complexity: ~2 (isolated responsibility)
 */
export class OCRStep implements PipelineStep<DocumentConversionData, DocumentConversionData> {
  readonly name = 'OCR Processing';
  readonly expectedDuration = 20; // 20% of total pipeline

  async execute(
    data: DocumentConversionData,
    context: PipelineContext
  ): Promise<DocumentConversionData> {
    
    // Extract text from document buffer
    const ocrResult = await ocrService.extractText(data.fileBuffer, data.mimeType);
    
    if (!ocrResult.text || ocrResult.text.trim().length === 0) {
      throw new Error('No text could be extracted from document');
    }

    // Add OCR results to data pipeline
    return {
      ...data,
      extractedText: ocrResult.text,
      ocrConfidence: ocrResult.confidence
    };
  }
}