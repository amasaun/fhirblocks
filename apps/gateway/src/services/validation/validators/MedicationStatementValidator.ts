import { MedicationStatement } from 'fhir/r4';
import { BaseResourceValidator } from '../BaseResourceValidator';
import { ValidationResultBuilder, ValidationContext } from '../ValidationTypes';

/**
 * MedicationStatement resource validator
 * Cyclomatic Complexity: Reduced from ~8 to ~3
 */
export class MedicationStatementValidator extends BaseResourceValidator<MedicationStatement> {
  readonly resourceType = 'MedicationStatement';

  protected validateResource(
    medStatement: MedicationStatement, 
    builder: ValidationResultBuilder,
    context?: ValidationContext
  ): void {
    // Required fields
    builder.requireField(medStatement, 'status', 'MedicationStatement status');

    // Must have medication[x]
    this.validateMedication(medStatement, builder);

    // US Core requirements
    this.validateUSCoreRequirements(medStatement, builder);

    // Validate subject reference
    if (medStatement.subject) {
      this.validateReference(medStatement.subject, builder, 'subject');
    }
  }

  /**
   * Validate medication reference or concept
   */
  private validateMedication(medStatement: MedicationStatement, builder: ValidationResultBuilder): void {
    if (!medStatement.medicationCodeableConcept && !medStatement.medicationReference) {
      builder.addError('medication[x]', 
        'MedicationStatement must have medicationCodeableConcept or medicationReference');
    }

    if (medStatement.medicationCodeableConcept) {
      this.validateCoding(
        medStatement.medicationCodeableConcept.coding, 
        builder, 
        'medicationCodeableConcept.coding'
      );
    }

    if (medStatement.medicationReference) {
      this.validateReference(medStatement.medicationReference, builder, 'medicationReference');
    }
  }

  /**
   * Validate US Core requirements
   */
  private validateUSCoreRequirements(medStatement: MedicationStatement, builder: ValidationResultBuilder): void {
    // US Core requires subject
    builder.recommendField(medStatement, 'subject', 'Subject reference', 'US Core requirement');

    // Effective date is commonly required
    if (!medStatement.effectiveDateTime && !medStatement.effectivePeriod) {
      builder.addWarning('effective[x]', 
        'MedicationStatement should have effectiveDateTime or effectivePeriod');
    }

    // Status should be from required value set
    if (medStatement.status) {
      const validStatuses = ['active', 'completed', 'entered-in-error', 'intended', 'stopped', 'on-hold', 'unknown', 'not-taken'];
      if (!validStatuses.includes(medStatement.status)) {
        builder.addWarning('status', `Status should be one of: ${validStatuses.join(', ')}`);
      }
    }
  }
}