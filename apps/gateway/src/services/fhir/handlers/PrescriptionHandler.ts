import { Bundle } from 'fhir/r4';
import { BaseDocumentHandler } from '../BaseDocumentHandler';
import { ExtractedEntities, DocumentMetadata } from '../interfaces';
import { DocumentType } from '../../documentDetector';

/**
 * Handles transformation of prescriptions to FHIR MedicationStatement
 * Cyclomatic Complexity: Reduced from ~6 to ~2
 */
export class PrescriptionHandler extends BaseDocumentHandler {
  
  canHandle(documentType: DocumentType): boolean {
    return documentType === DocumentType.PRESCRIPTION;
  }

  async transform(
    text: string,
    extractedEntities: ExtractedEntities,
    metadata: DocumentMetadata
  ): Promise<Bundle> {
    const bundle = this.factory.createBundle();
    const context = this.createResourceContext(metadata);

    // Add medications as MedicationStatements
    this.addMedications(bundle, extractedEntities.medications, context);

    // Add document reference for original prescription
    this.addDocumentReference(bundle, text, metadata, 'Prescription');

    return bundle;
  }
}