/**
 * FHIR-related types
 */

import { Resource, Bundle } from 'fhir/r4';

export type FHIRResource = Resource;
export type FHIRBundle = Bundle;

/**
 * Supported FHIR resource types in the FHIRBlocks platform
 */
export type SupportedFHIRResourceType =
  | 'Patient'
  | 'Observation'
  | 'Condition'
  | 'MedicationRequest'
  | 'AllergyIntolerance'
  | 'Immunization'
  | 'Procedure'
  | 'DiagnosticReport'
  | 'DocumentReference';

/**
 * FHIR data validation result
 */
export interface FHIRValidationResult {
  valid: boolean;
  errors?: string[];
  warnings?: string[];
}
