import { Patient } from 'fhir/r4';
import { BaseResourceValidator } from '../BaseResourceValidator';
import { ValidationResultBuilder, ValidationContext } from '../ValidationTypes';

/**
 * Patient resource validator
 * Cyclomatic Complexity: Reduced from ~8 to ~3
 */
export class PatientValidator extends BaseResourceValidator<Patient> {
  readonly resourceType = 'Patient';

  protected validateResource(
    patient: Patient, 
    builder: ValidationResultBuilder,
    context?: ValidationContext
  ): void {
    // US Core Patient requirements
    this.validateUSCoreRequirements(patient, builder);
    
    // Validate identifiers if present
    if (patient.identifier) {
      this.validateIdentifiers(patient.identifier, builder);
    }

    // Validate names if present
    if (patient.name) {
      this.validateNames(patient.name, builder);
    }
  }

  /**
   * Validate US Core Patient requirements
   */
  private validateUSCoreRequirements(patient: Patient, builder: ValidationResultBuilder): void {
    // US Core Patient requires name or identifier
    if (!patient.name && !patient.identifier) {
      builder.addError('Patient', 'Patient must have either name or identifier (US Core requirement)');
    }

    // Gender is required in US Core
    builder.recommendField(patient, 'gender', 'Gender', 'US Core requirement');

    // Birth date is commonly required
    builder.recommendField(patient, 'birthDate', 'Birth date', 'important for age calculations');
  }

  /**
   * Validate patient identifiers
   */
  private validateIdentifiers(identifiers: any[], builder: ValidationResultBuilder): void {
    identifiers.forEach((identifier, index) => {
      const path = `identifier[${index}]`;
      
      if (!identifier.value) {
        builder.addError(`${path}.value`, 'Identifier must have a value');
      }
      
      if (!identifier.system) {
        builder.addWarning(`${path}.system`, 'Identifier should have a system');
      }
    });
  }

  /**
   * Validate patient names
   */
  private validateNames(names: any[], builder: ValidationResultBuilder): void {
    names.forEach((name, index) => {
      const path = `name[${index}]`;
      
      if (!name.family && !name.given && !name.text) {
        builder.addError(path, 'Name must have family, given, or text');
      }
    });
  }
}