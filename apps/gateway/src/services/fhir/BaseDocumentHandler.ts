import { Bundle } from 'fhir/r4';
import { DocumentHandler, ExtractedEntities, DocumentMetadata, ResourceContext } from './interfaces';
import { FHIRResourceFactory } from './FHIRResourceFactory';
import { DocumentType } from '../documentDetector';

/**
 * Base class for document handlers with common functionality
 */
export abstract class BaseDocumentHandler implements DocumentHandler {
  protected factory: FHIRResourceFactory;

  constructor() {
    this.factory = new FHIRResourceFactory();
  }

  abstract canHandle(documentType: DocumentType): boolean;
  abstract transform(
    text: string, 
    extractedEntities: ExtractedEntities, 
    metadata: DocumentMetadata
  ): Promise<Bundle>;

  /**
   * Create resource context from metadata
   */
  protected createResourceContext(metadata: DocumentMetadata): ResourceContext {
    return {
      patientId: metadata.patientId,
      uploadDate: metadata.uploadDate || new Date(),
      fileName: metadata.fileName
    };
  }

  /**
   * Add document reference to bundle (common across all handlers)
   */
  protected addDocumentReference(
    bundle: Bundle,
    text: string,
    metadata: DocumentMetadata,
    docType: string
  ): void {
    const context = this.createResourceContext(metadata);
    const docRef = this.factory.createDocumentReference(text, context, docType);
    this.factory.addResourceToBundle(bundle, docRef);
  }

  /**
   * Add medications to bundle (common pattern)
   */
  protected addMedications(
    bundle: Bundle,
    medications: string[] | undefined,
    context: ResourceContext
  ): void {
    if (!medications) return;

    medications.forEach(medication => {
      const medStatement = this.factory.createMedicationStatement(medication, context);
      this.factory.addResourceToBundle(bundle, medStatement);
    });
  }

  /**
   * Add conditions to bundle (common pattern)
   */
  protected addConditions(
    bundle: Bundle,
    conditions: string[] | undefined,
    context: ResourceContext
  ): void {
    if (!conditions) return;

    conditions.forEach(condition => {
      const conditionResource = this.factory.createCondition(condition, context);
      this.factory.addResourceToBundle(bundle, conditionResource);
    });
  }

  /**
   * Add vital signs as observations (common pattern)
   */
  protected addVitalSigns(
    bundle: Bundle,
    vitals: any[] | undefined,
    context: ResourceContext
  ): string[] {
    if (!vitals) return [];

    const observationIds: string[] = [];

    vitals.forEach(vital => {
      const observation = this.factory.createObservation(vital, context);
      this.factory.addResourceToBundle(bundle, observation);
      observationIds.push(observation.id!);
    });

    return observationIds;
  }
}