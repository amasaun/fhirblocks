import { PipelineStep, PipelineContext } from '../JobPipeline';
import { fhirTransformerV2 } from '../../fhirTransformerV2';
import { DocumentConversionData } from './OCRStep';
import { Bundle } from 'fhir/r4';

/**
 * Data after FHIR transformation
 */
export interface FHIRTransformData extends DocumentConversionData {
  fhirBundle?: Bundle;
  documentType?: string;
  extractedEntities?: any;
}

/**
 * FHIR transformation pipeline step
 * Converts extracted text to FHIR Bundle
 * 
 * Cyclomatic Complexity: ~2 (isolated responsibility)
 */
export class FHIRTransformStep implements PipelineStep<DocumentConversionData, FHIRTransformData> {
  readonly name = 'FHIR Transformation';
  readonly expectedDuration = 20; // 20% of total pipeline

  async execute(
    data: DocumentConversionData,
    context: PipelineContext
  ): Promise<FHIRTransformData> {
    
    if (!data.extractedText) {
      throw new Error('No extracted text available for FHIR transformation');
    }

    // Transform text to FHIR bundle
    const transformResult = await fhirTransformerV2.transformToFHIR(
      data.extractedText,
      {
        fileName: data.fileName,
        mimeType: data.mimeType,
        uploadDate: new Date(),
        patientId: data.userId
      }
    );

    // Add transformation results to pipeline data
    return {
      ...data,
      fhirBundle: transformResult.bundle,
      documentType: transformResult.documentType,
      extractedEntities: transformResult.extractedEntities
    };
  }
}