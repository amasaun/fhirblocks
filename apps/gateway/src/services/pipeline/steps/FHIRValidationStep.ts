import { PipelineStep, PipelineContext } from '../JobPipeline';
import { fhirValidatorV2 } from '../../fhirValidatorV2';
import { FHIRTransformData } from './FHIRTransformStep';
import logger from '../../../utils/logger';

/**
 * Data after FHIR validation
 */
export interface FHIRValidationData extends FHIRTransformData {
  validationResult?: {
    valid: boolean;
    errorCount: number;
    warningCount: number;
    errors?: any[];
    warnings?: any[];
  };
}

/**
 * FHIR validation pipeline step
 * Validates FHIR bundle against US Core profiles
 * 
 * Cyclomatic Complexity: ~3 (isolated responsibility with error handling)
 */
export class FHIRValidationStep implements PipelineStep<FHIRTransformData, FHIRValidationData> {
  readonly name = 'FHIR Validation';
  readonly expectedDuration = 15; // 15% of total pipeline

  async execute(
    data: FHIRTransformData,
    context: PipelineContext
  ): Promise<FHIRValidationData> {
    
    if (!data.fhirBundle) {
      throw new Error('No FHIR bundle available for validation');
    }

    // Validate FHIR bundle
    const validationResult = await fhirValidatorV2.validateAgainstUSCore(data.fhirBundle);
    
    // Log validation issues but don't fail the pipeline for warnings
    if (!validationResult.valid) {
      logger.warn('FHIR validation failed, continuing with warnings', {
        jobId: context.jobId,
        recordId: data.recordId,
        errors: validationResult.errors,
        warnings: validationResult.warnings
      });
    }

    // Add validation results to pipeline data
    return {
      ...data,
      validationResult: {
        valid: validationResult.valid,
        errorCount: validationResult.errors.length,
        warningCount: validationResult.warnings.length,
        errors: validationResult.errors,
        warnings: validationResult.warnings
      }
    };
  }
}