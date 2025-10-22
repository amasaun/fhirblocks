import { Bundle, Resource } from 'fhir/r4';
import { Fhir } from 'fhir';
import logger from '../utils/logger';

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

export interface ValidationError {
  path: string;
  message: string;
  severity: 'error';
}

export interface ValidationWarning {
  path: string;
  message: string;
  severity: 'warning';
}

class FHIRValidator {
  private fhir: Fhir;

  constructor() {
    // Initialize FHIR parser/validator with R4 version
    this.fhir = new Fhir();
  }

  /**
   * Validate a FHIR Bundle against R4 specifications
   */
  async validateBundle(bundle: Bundle): Promise<ValidationResult> {
    const result: ValidationResult = {
      valid: true,
      errors: [],
      warnings: []
    };

    try {
      // Validate bundle structure
      if (!bundle.resourceType || bundle.resourceType !== 'Bundle') {
        result.valid = false;
        result.errors.push({
          path: 'Bundle.resourceType',
          message: 'Bundle must have resourceType "Bundle"',
          severity: 'error'
        });
      }

      if (!bundle.type) {
        result.valid = false;
        result.errors.push({
          path: 'Bundle.type',
          message: 'Bundle must have a type',
          severity: 'error'
        });
      }

      // Validate bundle entries
      if (bundle.entry && Array.isArray(bundle.entry)) {
        for (let i = 0; i < bundle.entry.length; i++) {
          const entry = bundle.entry[i];
          
          if (!entry.resource) {
            result.warnings.push({
              path: `Bundle.entry[${i}].resource`,
              message: 'Bundle entry missing resource',
              severity: 'warning'
            });
            continue;
          }

          // Validate individual resource
          const resourceValidation = await this.validateResource(entry.resource);
          
          // Add path context to errors
          resourceValidation.errors.forEach(error => {
            error.path = `Bundle.entry[${i}].resource.${error.path}`;
            result.errors.push(error);
          });

          resourceValidation.warnings.forEach(warning => {
            warning.path = `Bundle.entry[${i}].resource.${warning.path}`;
            result.warnings.push(warning);
          });

          if (!resourceValidation.valid) {
            result.valid = false;
          }
        }
      }

      // Try to serialize and parse to check for structural issues
      try {
        const serialized = JSON.stringify(bundle);
        JSON.parse(serialized);
      } catch (error) {
        result.valid = false;
        result.errors.push({
          path: 'Bundle',
          message: 'Bundle has invalid JSON structure',
          severity: 'error'
        });
      }

    } catch (error) {
      logger.error('Bundle validation error', { error });
      result.valid = false;
      result.errors.push({
        path: 'Bundle',
        message: `Validation error: ${error}`,
        severity: 'error'
      });
    }

    logger.info('Bundle validation complete', {
      valid: result.valid,
      errorCount: result.errors.length,
      warningCount: result.warnings.length
    });

    return result;
  }

  /**
   * Validate an individual FHIR resource
   */
  async validateResource(resource: Resource): Promise<ValidationResult> {
    const result: ValidationResult = {
      valid: true,
      errors: [],
      warnings: []
    };

    try {
      // Check required fields based on resource type
      if (!resource.resourceType) {
        result.valid = false;
        result.errors.push({
          path: 'resourceType',
          message: 'Resource must have a resourceType',
          severity: 'error'
        });
        return result;
      }

      // Resource-specific validation
      switch (resource.resourceType) {
        case 'Patient':
          this.validatePatient(resource as any, result);
          break;
        
        case 'Observation':
          this.validateObservation(resource as any, result);
          break;
        
        case 'MedicationStatement':
          this.validateMedicationStatement(resource as any, result);
          break;
        
        case 'Condition':
          this.validateCondition(resource as any, result);
          break;
        
        case 'DocumentReference':
          this.validateDocumentReference(resource as any, result);
          break;
        
        case 'DiagnosticReport':
          this.validateDiagnosticReport(resource as any, result);
          break;
        
        case 'Procedure':
          this.validateProcedure(resource as any, result);
          break;
        
        case 'Organization':
          this.validateOrganization(resource as any, result);
          break;
        
        default:
          // Basic validation for other resource types
          if (!resource.id) {
            result.warnings.push({
              path: 'id',
              message: 'Resource should have an id',
              severity: 'warning'
            });
          }
      }

    } catch (error) {
      logger.error('Resource validation error', { error, resourceType: resource.resourceType });
      result.valid = false;
      result.errors.push({
        path: resource.resourceType,
        message: `Validation error: ${error}`,
        severity: 'error'
      });
    }

    return result;
  }

  /**
   * Validate Patient resource
   */
  private validatePatient(patient: any, result: ValidationResult): void {
    // US Core Patient requires name or identifier
    if (!patient.name && !patient.identifier) {
      result.errors.push({
        path: 'Patient',
        message: 'Patient must have either name or identifier (US Core requirement)',
        severity: 'error'
      });
      result.valid = false;
    }

    // Check for gender (required in US Core)
    if (!patient.gender) {
      result.warnings.push({
        path: 'Patient.gender',
        message: 'Patient should have gender (US Core requirement)',
        severity: 'warning'
      });
    }
  }

  /**
   * Validate Observation resource
   */
  private validateObservation(observation: any, result: ValidationResult): void {
    // Required fields
    if (!observation.status) {
      result.errors.push({
        path: 'Observation.status',
        message: 'Observation must have status',
        severity: 'error'
      });
      result.valid = false;
    }

    if (!observation.code) {
      result.errors.push({
        path: 'Observation.code',
        message: 'Observation must have code',
        severity: 'error'
      });
      result.valid = false;
    }

    // US Core requires effective[x] and value[x] or dataAbsentReason
    if (!observation.effectiveDateTime && !observation.effectivePeriod) {
      result.warnings.push({
        path: 'Observation.effective[x]',
        message: 'Observation should have effectiveDateTime or effectivePeriod (US Core requirement)',
        severity: 'warning'
      });
    }
  }

  /**
   * Validate MedicationStatement resource
   */
  private validateMedicationStatement(medStatement: any, result: ValidationResult): void {
    // Required fields
    if (!medStatement.status) {
      result.errors.push({
        path: 'MedicationStatement.status',
        message: 'MedicationStatement must have status',
        severity: 'error'
      });
      result.valid = false;
    }

    // Must have medication[x]
    if (!medStatement.medicationCodeableConcept && !medStatement.medicationReference) {
      result.errors.push({
        path: 'MedicationStatement.medication[x]',
        message: 'MedicationStatement must have medicationCodeableConcept or medicationReference',
        severity: 'error'
      });
      result.valid = false;
    }

    // US Core requires subject
    if (!medStatement.subject) {
      result.warnings.push({
        path: 'MedicationStatement.subject',
        message: 'MedicationStatement should have subject reference (US Core requirement)',
        severity: 'warning'
      });
    }
  }

  /**
   * Validate Condition resource
   */
  private validateCondition(condition: any, result: ValidationResult): void {
    // Required fields for US Core
    if (!condition.clinicalStatus) {
      result.errors.push({
        path: 'Condition.clinicalStatus',
        message: 'Condition must have clinicalStatus',
        severity: 'error'
      });
      result.valid = false;
    }

    if (!condition.code) {
      result.errors.push({
        path: 'Condition.code',
        message: 'Condition must have code',
        severity: 'error'
      });
      result.valid = false;
    }

    // US Core requires subject
    if (!condition.subject) {
      result.warnings.push({
        path: 'Condition.subject',
        message: 'Condition should have subject reference (US Core requirement)',
        severity: 'warning'
      });
    }
  }

  /**
   * Validate DocumentReference resource
   */
  private validateDocumentReference(docRef: any, result: ValidationResult): void {
    // Required fields
    if (!docRef.status) {
      result.errors.push({
        path: 'DocumentReference.status',
        message: 'DocumentReference must have status',
        severity: 'error'
      });
      result.valid = false;
    }

    if (!docRef.content || !Array.isArray(docRef.content) || docRef.content.length === 0) {
      result.errors.push({
        path: 'DocumentReference.content',
        message: 'DocumentReference must have at least one content entry',
        severity: 'error'
      });
      result.valid = false;
    } else {
      // Validate content entries
      docRef.content.forEach((content: any, index: number) => {
        if (!content.attachment) {
          result.errors.push({
            path: `DocumentReference.content[${index}].attachment`,
            message: 'DocumentReference content must have attachment',
            severity: 'error'
          });
          result.valid = false;
        }
      });
    }

    // US Core recommendations
    if (!docRef.type) {
      result.warnings.push({
        path: 'DocumentReference.type',
        message: 'DocumentReference should have type (US Core recommendation)',
        severity: 'warning'
      });
    }
  }

  /**
   * Validate DiagnosticReport resource
   */
  private validateDiagnosticReport(report: any, result: ValidationResult): void {
    // Required fields
    if (!report.status) {
      result.errors.push({
        path: 'DiagnosticReport.status',
        message: 'DiagnosticReport must have status',
        severity: 'error'
      });
      result.valid = false;
    }

    if (!report.code) {
      result.errors.push({
        path: 'DiagnosticReport.code',
        message: 'DiagnosticReport must have code',
        severity: 'error'
      });
      result.valid = false;
    }

    // US Core requires effective[x]
    if (!report.effectiveDateTime && !report.effectivePeriod) {
      result.warnings.push({
        path: 'DiagnosticReport.effective[x]',
        message: 'DiagnosticReport should have effectiveDateTime or effectivePeriod (US Core requirement)',
        severity: 'warning'
      });
    }
  }

  /**
   * Validate Procedure resource
   */
  private validateProcedure(procedure: any, result: ValidationResult): void {
    // Required fields
    if (!procedure.status) {
      result.errors.push({
        path: 'Procedure.status',
        message: 'Procedure must have status',
        severity: 'error'
      });
      result.valid = false;
    }

    if (!procedure.code) {
      result.errors.push({
        path: 'Procedure.code',
        message: 'Procedure must have code',
        severity: 'error'
      });
      result.valid = false;
    }

    // US Core requires subject
    if (!procedure.subject) {
      result.warnings.push({
        path: 'Procedure.subject',
        message: 'Procedure should have subject reference (US Core requirement)',
        severity: 'warning'
      });
    }
  }

  /**
   * Validate Organization resource
   */
  private validateOrganization(organization: any, result: ValidationResult): void {
    // Required fields for US Core
    if (!organization.name) {
      result.errors.push({
        path: 'Organization.name',
        message: 'Organization must have name',
        severity: 'error'
      });
      result.valid = false;
    }

    // US Core requires active status
    if (organization.active === undefined) {
      result.warnings.push({
        path: 'Organization.active',
        message: 'Organization should have active status (US Core requirement)',
        severity: 'warning'
      });
    }
  }

  /**
   * Validate against US Core profiles
   */
  async validateAgainstUSCore(bundle: Bundle): Promise<ValidationResult> {
    // First do basic validation
    const basicValidation = await this.validateBundle(bundle);
    
    // Add US Core specific checks
    if (bundle.entry) {
      for (const entry of bundle.entry) {
        if (entry.resource) {
          // Check for US Core required extensions and profiles
          this.checkUSCoreCompliance(entry.resource, basicValidation);
        }
      }
    }

    return basicValidation;
  }

  /**
   * Check US Core compliance for a resource
   */
  private checkUSCoreCompliance(resource: Resource, result: ValidationResult): void {
    // Check for US Core profile declaration
    if (!resource.meta?.profile) {
      result.warnings.push({
        path: `${resource.resourceType}.meta.profile`,
        message: `${resource.resourceType} should declare US Core profile`,
        severity: 'warning'
      });
    }

    // Resource-specific US Core requirements
    switch (resource.resourceType) {
      case 'Patient':
        // US Core Patient must have race and ethnicity extensions
        if (!resource.extension?.some(ext => ext.url?.includes('race'))) {
          result.warnings.push({
            path: `${resource.resourceType}.extension`,
            message: 'US Core Patient should have race extension',
            severity: 'warning'
          });
        }
        break;
      
      case 'Observation':
        // US Core Vital Signs require specific LOINC codes
        const observation = resource as any;
        if (observation.code?.coding?.[0]?.system === 'http://loinc.org') {
          // Validate it's a recognized vital sign code
          const vitalSignCodes = ['8867-4', '8310-5', '9279-1', '59408-5', '29463-7', '8302-2', '85354-9'];
          if (observation.category?.[0]?.coding?.[0]?.code === 'vital-signs' &&
              !vitalSignCodes.includes(observation.code.coding[0].code)) {
            result.warnings.push({
              path: `${resource.resourceType}.code`,
              message: 'Vital sign observations should use standard LOINC codes',
              severity: 'warning'
            });
          }
        }
        break;
    }
  }
}

export const fhirValidator = new FHIRValidator();