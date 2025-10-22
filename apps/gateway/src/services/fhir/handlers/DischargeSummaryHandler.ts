import { Bundle } from 'fhir/r4';
import { BaseDocumentHandler } from '../BaseDocumentHandler';
import { ExtractedEntities, DocumentMetadata } from '../interfaces';
import { DocumentType } from '../../documentDetector';

/**
 * Handles transformation of discharge summaries to FHIR resources
 * Cyclomatic Complexity: Reduced from ~8 to ~2
 */
export class DischargeSummaryHandler extends BaseDocumentHandler {
  
  canHandle(documentType: DocumentType): boolean {
    return documentType === DocumentType.DISCHARGE_SUMMARY;
  }

  async transform(
    text: string,
    extractedEntities: ExtractedEntities,
    metadata: DocumentMetadata
  ): Promise<Bundle> {
    const bundle = this.factory.createBundle();
    const context = this.createResourceContext(metadata);

    // Add conditions from discharge summary
    this.addConditions(bundle, extractedEntities.conditions, context);

    // Add discharge medications
    this.addMedications(bundle, extractedEntities.medications, context);

    // Add document reference for original summary
    this.addDocumentReference(bundle, text, metadata, 'Discharge Summary');

    return bundle;
  }
}