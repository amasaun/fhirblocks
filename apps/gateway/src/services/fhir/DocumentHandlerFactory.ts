import { DocumentHandler } from './interfaces';
import { DocumentType } from '../documentDetector';
import { LabReportHandler } from './handlers/LabReportHandler';
import { PrescriptionHandler } from './handlers/PrescriptionHandler';
import { DischargeSummaryHandler } from './handlers/DischargeSummaryHandler';
import { ImagingReportHandler } from './handlers/ImagingReportHandler';
import { ClinicalNoteHandler } from './handlers/ClinicalNoteHandler';
import { InsuranceCardHandler } from './handlers/InsuranceCardHandler';
import { GenericDocumentHandler } from './handlers/GenericDocumentHandler';

/**
 * Factory and registry for document handlers
 * Eliminates the giant switch statement complexity
 */
export class DocumentHandlerFactory {
  private handlers: DocumentHandler[];
  private fallbackHandler: DocumentHandler;

  constructor() {
    // Initialize all handlers
    this.handlers = [
      new LabReportHandler(),
      new PrescriptionHandler(),
      new DischargeSummaryHandler(),
      new ImagingReportHandler(),
      new ClinicalNoteHandler(),
      new InsuranceCardHandler()
    ];
    
    // Generic handler as fallback
    this.fallbackHandler = new GenericDocumentHandler();
  }

  /**
   * Get appropriate handler for document type
   * Cyclomatic Complexity: ~2 (down from 6+ in original switch statement)
   */
  getHandler(documentType: DocumentType): DocumentHandler {
    // Find first handler that can handle this document type
    const handler = this.handlers.find(h => h.canHandle(documentType));
    
    // Return specific handler or fallback to generic handler
    return handler || this.fallbackHandler;
  }

  /**
   * Register a new handler (for extensibility)
   */
  registerHandler(handler: DocumentHandler): void {
    this.handlers.push(handler);
  }

  /**
   * Get all registered handlers (for testing/debugging)
   */
  getAllHandlers(): DocumentHandler[] {
    return [...this.handlers, this.fallbackHandler];
  }
}