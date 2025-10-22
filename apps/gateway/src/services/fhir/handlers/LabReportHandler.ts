import { Bundle } from 'fhir/r4';
import { BaseDocumentHandler } from '../BaseDocumentHandler';
import { ExtractedEntities, DocumentMetadata } from '../interfaces';
import { DocumentType } from '../../documentDetector';

/**
 * Handles transformation of lab reports to FHIR DiagnosticReport
 * Cyclomatic Complexity: Reduced from ~8 to ~2
 */
export class LabReportHandler extends BaseDocumentHandler {
  
  canHandle(documentType: DocumentType): boolean {
    return documentType === DocumentType.LAB_REPORT;
  }

  async transform(
    text: string,
    extractedEntities: ExtractedEntities,
    metadata: DocumentMetadata
  ): Promise<Bundle> {
    const bundle = this.factory.createBundle();
    const context = this.createResourceContext(metadata);

    // Create DiagnosticReport for lab results
    const diagnosticReport = this.factory.createLabDiagnosticReport(context);
    this.factory.addResourceToBundle(bundle, diagnosticReport);

    // Add vital signs as observations
    const observationIds = this.addVitalSigns(bundle, extractedEntities.vitals, context);

    // Link observations to diagnostic report
    observationIds.forEach(id => {
      this.factory.linkObservationToReport(diagnosticReport, id);
    });

    // Add document reference for original file
    this.addDocumentReference(bundle, text, metadata, 'Laboratory Report');

    return bundle;
  }
}