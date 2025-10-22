// Main interfaces and types
export * from './interfaces';

// Base classes
export { BaseDocumentHandler } from './BaseDocumentHandler';
export { FHIRResourceFactory } from './FHIRResourceFactory';

// Document handlers
export { LabReportHandler } from './handlers/LabReportHandler';
export { PrescriptionHandler } from './handlers/PrescriptionHandler';
export { DischargeSummaryHandler } from './handlers/DischargeSummaryHandler';
export { ImagingReportHandler } from './handlers/ImagingReportHandler';
export { ClinicalNoteHandler } from './handlers/ClinicalNoteHandler';
export { InsuranceCardHandler } from './handlers/InsuranceCardHandler';
export { GenericDocumentHandler } from './handlers/GenericDocumentHandler';

// Factory
export { DocumentHandlerFactory } from './DocumentHandlerFactory';