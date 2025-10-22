import { Bundle } from 'fhir/r4';
import { DocumentType } from '../documentDetector';

/**
 * Base interface for all FHIR transformation handlers
 */
export interface DocumentHandler {
  canHandle(documentType: DocumentType): boolean;
  transform(
    text: string, 
    extractedEntities: ExtractedEntities, 
    metadata: DocumentMetadata
  ): Promise<Bundle>;
}

/**
 * Extracted medical entities from text
 */
export interface ExtractedEntities {
  medications?: string[];
  conditions?: string[];
  procedures?: string[];
  vitals?: VitalSign[];
  providers?: string[];
  organizations?: string[];
}

/**
 * Vital sign data structure
 */
export interface VitalSign {
  type: string;
  value: string;
  fullMatch: string;
}

/**
 * Document metadata
 */
export interface DocumentMetadata {
  fileName?: string;
  mimeType?: string;
  uploadDate?: Date;
  patientId?: string;
}

/**
 * Transformation result
 */
export interface TransformationResult {
  bundle: Bundle;
  documentType: DocumentType;
  extractedEntities?: ExtractedEntities;
}

/**
 * FHIR resource creation context
 */
export interface ResourceContext {
  patientId?: string;
  uploadDate: Date;
  fileName?: string;
}