import { Resource } from 'fhir/r4';
import { ResourceValidator, ValidationResult, ValidationContext } from './ValidationTypes';
import { ValidationResultBuilder } from './ValidationResultBuilder';

/**
 * Base class for resource validators with common validation logic
 */
export abstract class BaseResourceValidator<T extends Resource> implements ResourceValidator<T> {
  abstract readonly resourceType: string;

  /**
   * Validate a resource
   */
  validate(resource: T, context?: ValidationContext): ValidationResult {
    const builder = ValidationResultBuilder.create();

    // Basic resource validation
    this.validateBasicStructure(resource, builder);

    // Resource-specific validation (implemented by subclasses)
    this.validateResource(resource, builder, context);

    return builder.build();
  }

  /**
   * Validate basic FHIR resource structure
   */
  protected validateBasicStructure(resource: T, builder: ValidationResultBuilder): void {
    builder
      .requireField(resource, 'resourceType', 'Resource type')
      .recommendField(resource, 'id', 'Resource ID', 'helps with resource tracking');

    // Verify resource type matches expected type
    if (resource.resourceType && resource.resourceType !== this.resourceType) {
      builder.addError('resourceType', 
        `Expected resourceType '${this.resourceType}' but got '${resource.resourceType}'`);
    }
  }

  /**
   * Resource-specific validation (implemented by subclasses)
   */
  protected abstract validateResource(
    resource: T, 
    builder: ValidationResultBuilder, 
    context?: ValidationContext
  ): void;

  /**
   * Validate coding structure
   */
  protected validateCoding(coding: any, builder: ValidationResultBuilder, path: string): void {
    if (!coding) return;

    if (Array.isArray(coding)) {
      coding.forEach((code, index) => {
        this.validateSingleCoding(code, builder, `${path}[${index}]`);
      });
    } else {
      this.validateSingleCoding(coding, builder, path);
    }
  }

  /**
   * Validate single coding entry
   */
  private validateSingleCoding(coding: any, builder: ValidationResultBuilder, path: string): void {
    if (!coding.system && !coding.code && !coding.display) {
      builder.addWarning(path, 'Coding should have at least system, code, or display');
    }
    
    if (coding.code && !coding.system) {
      builder.addWarning(`${path}.system`, 'Code should have a system when code is present');
    }
  }

  /**
   * Validate reference structure
   */
  protected validateReference(reference: any, builder: ValidationResultBuilder, path: string): void {
    if (!reference) return;

    if (!reference.reference && !reference.identifier) {
      builder.addError(path, 'Reference must have either reference or identifier');
    }

    if (reference.reference && typeof reference.reference !== 'string') {
      builder.addError(`${path}.reference`, 'Reference must be a string');
    }
  }

  /**
   * Validate quantity structure
   */
  protected validateQuantity(quantity: any, builder: ValidationResultBuilder, path: string): void {
    if (!quantity) return;

    if (quantity.value !== undefined && typeof quantity.value !== 'number') {
      builder.addError(`${path}.value`, 'Quantity value must be a number');
    }

    if (quantity.code && !quantity.system) {
      builder.addWarning(`${path}.system`, 'Quantity unit should have a system when code is present');
    }
  }
}