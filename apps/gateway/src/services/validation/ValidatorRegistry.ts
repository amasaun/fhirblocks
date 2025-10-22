import { Resource, Bundle } from 'fhir/r4';
import { ResourceValidator, ValidationResult, ValidationContext } from './ValidationTypes';
import { ValidationResultBuilder } from './ValidationResultBuilder';

// Import all validators
import { PatientValidator } from './validators/PatientValidator';
import { ObservationValidator } from './validators/ObservationValidator';
import { MedicationStatementValidator } from './validators/MedicationStatementValidator';
import { ConditionValidator } from './validators/ConditionValidator';
import { DocumentReferenceValidator } from './validators/DocumentReferenceValidator';
import { DiagnosticReportValidator } from './validators/DiagnosticReportValidator';

/**
 * Registry for resource validators
 * Eliminates the giant switch statement in original validator
 * Cyclomatic Complexity: Reduced from 20+ to ~4
 */
export class ValidatorRegistry {
  private validators = new Map<string, ResourceValidator>();

  constructor() {
    // Register all validators
    this.registerValidator(new PatientValidator());
    this.registerValidator(new ObservationValidator());
    this.registerValidator(new MedicationStatementValidator());
    this.registerValidator(new ConditionValidator());
    this.registerValidator(new DocumentReferenceValidator());
    this.registerValidator(new DiagnosticReportValidator());
  }

  /**
   * Register a resource validator
   */
  registerValidator(validator: ResourceValidator): void {
    this.validators.set(validator.resourceType, validator);
  }

  /**
   * Validate a single resource
   * Cyclomatic Complexity: ~2 (down from 8+ switch branches)
   */
  validateResource(resource: Resource, context?: ValidationContext): ValidationResult {
    // Get validator for resource type
    const validator = this.validators.get(resource.resourceType);
    
    if (validator) {
      return validator.validate(resource, context);
    }

    // Basic validation for unknown resource types
    return this.basicValidate(resource, context);
  }

  /**
   * Validate a FHIR Bundle
   * Cyclomatic Complexity: ~3 (simplified from complex nested loops)
   */
  validateBundle(bundle: Bundle): ValidationResult {
    const builder = ValidationResultBuilder.create();

    // Validate bundle structure
    this.validateBundleStructure(bundle, builder);

    // Validate bundle entries
    if (bundle.entry && Array.isArray(bundle.entry)) {
      bundle.entry.forEach((entry, index) => {
        if (entry.resource) {
          const context: ValidationContext = {
            path: `Bundle.entry[${index}].resource`,
            resourceType: entry.resource.resourceType,
            parentBundle: bundle
          };

          const resourceResult = this.validateResource(entry.resource, context);
          builder.merge(resourceResult, context.path);
        } else {
          builder.addWarning(`Bundle.entry[${index}].resource`, 'Bundle entry missing resource');
        }
      });
    }

    // Try JSON serialization test
    this.validateSerialization(bundle, builder);

    return builder.build();
  }

  /**
   * Basic validation for bundle structure
   */
  private validateBundleStructure(bundle: Bundle, builder: ValidationResultBuilder): void {
    builder
      .requireField(bundle, 'resourceType', 'Bundle resource type')
      .requireField(bundle, 'type', 'Bundle type');

    // Verify resource type
    if (bundle.resourceType && bundle.resourceType !== 'Bundle') {
      builder.addError('Bundle.resourceType', 'Bundle must have resourceType "Bundle"');
    }

    // Validate bundle type
    if (bundle.type) {
      const validTypes = [
        'document', 'message', 'transaction', 'transaction-response',
        'batch', 'batch-response', 'history', 'searchset', 'collection'
      ];
      
      if (!validTypes.includes(bundle.type)) {
        builder.addWarning('Bundle.type', `Bundle type should be one of: ${validTypes.join(', ')}`);
      }
    }
  }

  /**
   * Basic validation for unknown resource types
   */
  private basicValidate(resource: Resource, context?: ValidationContext): ValidationResult {
    const builder = ValidationResultBuilder.create();

    builder
      .requireField(resource, 'resourceType', 'Resource type')
      .recommendField(resource, 'id', 'Resource ID', 'helps with resource tracking');

    return builder.build();
  }

  /**
   * Validate JSON serialization
   */
  private validateSerialization(bundle: Bundle, builder: ValidationResultBuilder): void {
    try {
      const serialized = JSON.stringify(bundle);
      JSON.parse(serialized);
    } catch (error) {
      builder.addError('Bundle', `Bundle has invalid JSON structure: ${error}`);
    }
  }

  /**
   * Get all registered validators (for testing/debugging)
   */
  getRegisteredValidators(): Map<string, ResourceValidator> {
    return new Map(this.validators);
  }

  /**
   * Check if validator exists for resource type
   */
  hasValidator(resourceType: string): boolean {
    return this.validators.has(resourceType);
  }
}