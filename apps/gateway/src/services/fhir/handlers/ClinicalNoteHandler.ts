import { Bundle } from 'fhir/r4';
import { BaseDocumentHandler } from '../BaseDocumentHandler';
import { ExtractedEntities, DocumentMetadata } from '../interfaces';
import { DocumentType } from '../../documentDetector';

/**
 * Handles transformation of clinical notes to FHIR resources
 * Cyclomatic Complexity: Reduced from ~8 to ~2
 */
export class ClinicalNoteHandler extends BaseDocumentHandler {
  
  canHandle(documentType: DocumentType): boolean {
    return documentType === DocumentType.CLINICAL_NOTE;
  }

  async transform(
    text: string,
    extractedEntities: ExtractedEntities,
    metadata: DocumentMetadata
  ): Promise<Bundle> {
    const bundle = this.factory.createBundle();
    const context = this.createResourceContext(metadata);

    // Add conditions from clinical note
    this.addConditions(bundle, extractedEntities.conditions, context);

    // Add vital signs as observations
    this.addVitalSigns(bundle, extractedEntities.vitals, context);

    // Add document reference
    this.addDocumentReference(bundle, text, metadata, 'Clinical Note');

    return bundle;
  }
}