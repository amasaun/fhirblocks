import { Bundle } from 'fhir/r4';
import { BaseDocumentHandler } from '../BaseDocumentHandler';
import { ExtractedEntities, DocumentMetadata } from '../interfaces';
import { DocumentType } from '../../documentDetector';

/**
 * Handles transformation of imaging reports to FHIR DiagnosticReport
 * Cyclomatic Complexity: Reduced from ~6 to ~3
 */
export class ImagingReportHandler extends BaseDocumentHandler {
  
  canHandle(documentType: DocumentType): boolean {
    return documentType === DocumentType.IMAGING_REPORT;
  }

  async transform(
    text: string,
    extractedEntities: ExtractedEntities,
    metadata: DocumentMetadata
  ): Promise<Bundle> {
    const bundle = this.factory.createBundle();
    const context = this.createResourceContext(metadata);

    // Extract conclusion from text
    const conclusion = this.extractConclusion(text);

    // Create DiagnosticReport for imaging
    const diagnosticReport = this.factory.createImagingDiagnosticReport(context, conclusion);
    this.factory.addResourceToBundle(bundle, diagnosticReport);

    // Add document reference
    this.addDocumentReference(bundle, text, metadata, 'Imaging Report');

    return bundle;
  }

  /**
   * Extract conclusion/impression from radiology reports
   */
  private extractConclusion(text: string): string | undefined {
    const conclusionPatterns = [
      /(?:conclusion|impression|findings?):\s*([^\n]+(?:\n(?!\n)[^\n]+)*)/gi,
      /(?:summary|assessment):\s*([^\n]+(?:\n(?!\n)[^\n]+)*)/gi
    ];

    for (const pattern of conclusionPatterns) {
      const match = pattern.exec(text);
      if (match) {
        return match[1].trim();
      }
    }

    return undefined;
  }
}