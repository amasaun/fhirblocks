import { Bundle } from 'fhir/r4';
import { BaseDocumentHandler } from '../BaseDocumentHandler';
import { ExtractedEntities, DocumentMetadata } from '../interfaces';
import { DocumentType } from '../../documentDetector';

/**
 * Handles transformation of unknown/generic documents
 * Cyclomatic Complexity: ~1 (minimal complexity)
 */
export class GenericDocumentHandler extends BaseDocumentHandler {
  
  canHandle(documentType: DocumentType): boolean {
    // This is the fallback handler for unknown document types
    return documentType === DocumentType.UNKNOWN || 
           documentType === DocumentType.REFERRAL ||
           documentType === DocumentType.IMMUNIZATION_RECORD;
  }

  async transform(
    text: string,
    extractedEntities: ExtractedEntities,
    metadata: DocumentMetadata
  ): Promise<Bundle> {
    const bundle = this.factory.createBundle();

    // For unknown types, just create a basic DocumentReference
    this.addDocumentReference(bundle, text, metadata, 'Clinical Document');

    return bundle;
  }
}