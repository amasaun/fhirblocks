import { JobPipeline } from './JobPipeline';
import { OCRStep, DocumentConversionData } from './steps/OCRStep';
import { FHIRTransformStep } from './steps/FHIRTransformStep';
import { FHIRValidationStep } from './steps/FHIRValidationStep';
import { IPFSUploadStep } from './steps/IPFSUploadStep';
import { DatabaseUpdateStep, CompletedConversionData } from './steps/DatabaseUpdateStep';

/**
 * Factory for creating job processing pipelines
 * Centralizes pipeline configuration and eliminates switch statement complexity
 */
export class PipelineFactory {
  
  /**
   * Create document conversion pipeline
   * Replaces the complex document conversion job processor
   */
  static createDocumentConversionPipeline(): JobPipeline<DocumentConversionData, CompletedConversionData> {
    return JobPipeline
      .create<DocumentConversionData, CompletedConversionData>('Document Conversion')
      .addStep(new OCRStep())
      .addStep(new FHIRTransformStep())  
      .addStep(new FHIRValidationStep())
      .addStep(new IPFSUploadStep())
      .addStep(new DatabaseUpdateStep());
  }

  /**
   * Create FHIR validation only pipeline (for pre-validated bundles)
   */
  static createFHIRValidationPipeline(): JobPipeline<any, any> {
    return JobPipeline
      .create('FHIR Validation')
      .addStep(new FHIRValidationStep())
      .addStep(new DatabaseUpdateStep());
  }

  /**
   * Create IPFS upload only pipeline (for direct uploads)
   */
  static createIPFSUploadPipeline(): JobPipeline<any, any> {
    return JobPipeline
      .create('IPFS Upload')
      .addStep(new IPFSUploadStep())
      .addStep(new DatabaseUpdateStep());
  }

  /**
   * Get pipeline by name (for dynamic pipeline selection)
   */
  static getPipeline(pipelineName: string): JobPipeline<any, any> {
    switch (pipelineName) {
      case 'document-conversion':
        return this.createDocumentConversionPipeline();
      case 'fhir-validation':
        return this.createFHIRValidationPipeline();
      case 'ipfs-upload':
        return this.createIPFSUploadPipeline();
      default:
        throw new Error(`Unknown pipeline: ${pipelineName}`);
    }
  }

  /**
   * Get available pipeline names
   */
  static getAvailablePipelines(): string[] {
    return ['document-conversion', 'fhir-validation', 'ipfs-upload'];
  }
}