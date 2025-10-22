import { Condition } from 'fhir/r4';
import { BaseResourceValidator } from '../BaseResourceValidator';
import { ValidationResultBuilder, ValidationContext } from '../ValidationTypes';

/**
 * Condition resource validator
 * Cyclomatic Complexity: Reduced from ~8 to ~3
 */
export class ConditionValidator extends BaseResourceValidator<Condition> {
  readonly resourceType = 'Condition';

  protected validateResource(
    condition: Condition, 
    builder: ValidationResultBuilder,
    context?: ValidationContext
  ): void {
    // Required fields for US Core
    builder
      .requireField(condition, 'clinicalStatus', 'Condition clinical status')
      .requireField(condition, 'code', 'Condition code');

    // Validate clinical status
    if (condition.clinicalStatus) {
      this.validateClinicalStatus(condition.clinicalStatus, builder);
    }

    // Validate condition code
    if (condition.code) {
      this.validateCoding(condition.code.coding, builder, 'code.coding');
    }

    // US Core requirements
    this.validateUSCoreRequirements(condition, builder);

    // Validate subject reference
    if (condition.subject) {
      this.validateReference(condition.subject, builder, 'subject');
    }
  }

  /**
   * Validate clinical status coding
   */
  private validateClinicalStatus(clinicalStatus: any, builder: ValidationResultBuilder): void {
    const validClinicalStatuses = ['active', 'recurrence', 'relapse', 'inactive', 'remission', 'resolved'];
    
    if (clinicalStatus.coding) {
      const statusCode = clinicalStatus.coding.find((coding: any) => 
        coding.system === 'http://terminology.hl7.org/CodeSystem/condition-clinical'
      )?.code;

      if (statusCode && !validClinicalStatuses.includes(statusCode)) {
        builder.addWarning('clinicalStatus', 
          `Clinical status should be one of: ${validClinicalStatuses.join(', ')}`);
      }
    }
  }

  /**
   * Validate US Core requirements
   */
  private validateUSCoreRequirements(condition: Condition, builder: ValidationResultBuilder): void {
    // US Core requires subject
    builder.recommendField(condition, 'subject', 'Subject reference', 'US Core requirement');

    // Verification status is recommended
    builder.recommendField(condition, 'verificationStatus', 'Verification status', 'US Core recommendation');

    // Category is helpful for classification
    builder.recommendField(condition, 'category', 'Condition category', 'helps with condition classification');

    // Onset information is valuable
    if (!condition.onsetDateTime && !condition.onsetAge && !condition.onsetPeriod && !condition.onsetRange && !condition.onsetString) {
      builder.addWarning('onset[x]', 'Consider providing onset information when available');
    }
  }
}