import { 
  Bundle, 
  DocumentReference, 
  DiagnosticReport,
  Observation,
  MedicationStatement,
  Condition,
  Organization
} from 'fhir/r4';
import { v4 as uuidv4 } from 'uuid';
import logger from '../utils/logger';
import { DocumentType, detectDocumentType } from './documentDetector';

export interface TransformationResult {
  bundle: Bundle;
  documentType: DocumentType;
  extractedEntities?: {
    medications?: string[];
    conditions?: string[];
    procedures?: string[];
    vitals?: any[];
    providers?: string[];
    organizations?: string[];
  };
}

class FHIRTransformer {
  /**
   * Transform extracted text into a FHIR R4 Bundle
   */
  async transformToFHIR(
    extractedText: string,
    metadata: {
      fileName?: string;
      mimeType?: string;
      uploadDate?: Date;
      patientId?: string;
    }
  ): Promise<TransformationResult> {
    logger.info('Starting FHIR transformation', { 
      textLength: extractedText.length,
      fileName: metadata.fileName 
    });

    // Detect document type from content
    const documentType = detectDocumentType(extractedText, metadata.fileName);
    
    // Extract medical entities from text
    const extractedEntities = this.extractMedicalEntities(extractedText);

    // Create base bundle
    const bundle = this.createBaseBundle();

    // Add resources based on document type
    switch (documentType) {
      case DocumentType.LAB_REPORT:
        await this.addLabResources(bundle, extractedText, extractedEntities, metadata);
        break;
      
      case DocumentType.PRESCRIPTION:
        await this.addPrescriptionResources(bundle, extractedText, extractedEntities, metadata);
        break;
      
      case DocumentType.DISCHARGE_SUMMARY:
        await this.addDischargeSummaryResources(bundle, extractedText, extractedEntities, metadata);
        break;
      
      case DocumentType.IMAGING_REPORT:
        await this.addImagingResources(bundle, extractedText, extractedEntities, metadata);
        break;
      
      case DocumentType.CLINICAL_NOTE:
        await this.addClinicalNoteResources(bundle, extractedText, extractedEntities, metadata);
        break;
      
      case DocumentType.INSURANCE_CARD:
        await this.addInsuranceResources(bundle, extractedText, extractedEntities, metadata);
        break;
      
      default:
        // For unknown types, create a basic DocumentReference
        await this.addGenericDocumentReference(bundle, extractedText, metadata);
    }

    return {
      bundle,
      documentType,
      extractedEntities: extractedEntities || {}
    };
  }

  /**
   * Extract medical entities from text using pattern matching and NLP
   */
  private extractMedicalEntities(text: string): TransformationResult['extractedEntities'] {
    const entities: TransformationResult['extractedEntities'] = {
      medications: [],
      conditions: [],
      procedures: [],
      vitals: [],
      providers: [],
      organizations: []
    };

    // Extract medications (common patterns)
    const medicationPatterns = [
      /(?:prescribed|medication|drug|rx):\s*([^\n,]+)/gi,
      /(\w+)\s+\d+\s*mg/gi,
      /(\w+)\s+\d+\s*mcg/gi,
      /(\w+)\s+\d+\s*units?/gi
    ];

    for (const pattern of medicationPatterns) {
      const matches = text.matchAll(pattern);
      for (const match of matches) {
        if (match[1] && !entities.medications!.includes(match[1])) {
          entities.medications!.push(match[1].trim());
        }
      }
    }

    // Extract vital signs
    const vitalPatterns = {
      bloodPressure: /(?:bp|blood pressure)[:\s]+(\d+\/\d+)/gi,
      heartRate: /(?:hr|heart rate|pulse)[:\s]+(\d+)/gi,
      temperature: /(?:temp|temperature)[:\s]+(\d+\.?\d*)\s*(?:f|c|°)/gi,
      respiratoryRate: /(?:rr|respiratory rate)[:\s]+(\d+)/gi,
      oxygenSaturation: /(?:spo2|o2 sat|oxygen)[:\s]+(\d+)%?/gi,
      weight: /(?:weight|wt)[:\s]+(\d+\.?\d*)\s*(?:kg|lbs?|pounds?)/gi,
      height: /(?:height|ht)[:\s]+(\d+\.?\d*)\s*(?:cm|in|inches|feet|ft)/gi
    };

    for (const [vitalType, pattern] of Object.entries(vitalPatterns)) {
      const matches = text.matchAll(pattern);
      for (const match of matches) {
        entities.vitals!.push({
          type: vitalType,
          value: match[1],
          fullMatch: match[0]
        });
      }
    }

    // Extract diagnoses/conditions
    const conditionPatterns = [
      /(?:diagnosis|diagnosed with|assessment):\s*([^\n]+)/gi,
      /(?:icd-10|icd10)[:\s]+([A-Z]\d{2}\.?\d*)\s*[-–]\s*([^\n]+)/gi
    ];

    for (const pattern of conditionPatterns) {
      const matches = text.matchAll(pattern);
      for (const match of matches) {
        const condition = match[2] || match[1];
        if (condition && !entities.conditions!.includes(condition)) {
          entities.conditions!.push(condition.trim());
        }
      }
    }

    // Extract provider names
    const providerPatterns = [
      /(?:dr\.|doctor|physician|provider)[:\s]+([A-Z][a-z]+\s+[A-Z][a-z]+)/g,
      /([A-Z][a-z]+\s+[A-Z][a-z]+),?\s+(?:MD|DO|NP|PA|RN)/g
    ];

    for (const pattern of providerPatterns) {
      const matches = text.matchAll(pattern);
      for (const match of matches) {
        if (match[1] && !entities.providers!.includes(match[1])) {
          entities.providers!.push(match[1].trim());
        }
      }
    }

    return entities;
  }

  /**
   * Create base FHIR Bundle
   */
  private createBaseBundle(): Bundle {
    return {
      resourceType: 'Bundle',
      id: uuidv4(),
      type: 'document',
      timestamp: new Date().toISOString(),
      entry: []
    };
  }

  /**
   * Add lab report resources to bundle
   */
  private async addLabResources(
    bundle: Bundle, 
    text: string, 
    entities: TransformationResult['extractedEntities'],
    metadata: any
  ): Promise<void> {
    // Create DiagnosticReport
    const diagnosticReport: DiagnosticReport = {
      resourceType: 'DiagnosticReport',
      id: uuidv4(),
      status: 'final',
      code: {
        coding: [{
          system: 'http://loinc.org',
          code: '11502-2',
          display: 'Laboratory report'
        }]
      },
      effectiveDateTime: metadata.uploadDate?.toISOString() || new Date().toISOString(),
      issued: new Date().toISOString()
    };

    bundle.entry!.push({
      fullUrl: `urn:uuid:${diagnosticReport.id}`,
      resource: diagnosticReport
    });

    // Add observations for vital signs and lab values
    if (entities?.vitals) {
      for (const vital of entities.vitals) {
        const observation = this.createObservation(vital);
        bundle.entry!.push({
          fullUrl: `urn:uuid:${observation.id}`,
          resource: observation
        });

        // Link observation to diagnostic report
        if (!diagnosticReport.result) {
          diagnosticReport.result = [];
        }
        diagnosticReport.result.push({
          reference: `urn:uuid:${observation.id}`
        });
      }
    }

    // Add document reference for original file
    this.addDocumentReference(bundle, text, metadata, 'Laboratory Report');
  }

  /**
   * Add prescription resources to bundle
   */
  private async addPrescriptionResources(
    bundle: Bundle,
    text: string,
    entities: TransformationResult['extractedEntities'],
    metadata: any
  ): Promise<void> {
    // Create MedicationStatements for each medication found
    if (entities?.medications) {
      for (const medication of entities.medications) {
        const medStatement: MedicationStatement = {
          resourceType: 'MedicationStatement',
          id: uuidv4(),
          status: 'active',
          subject: {
            reference: `Patient/${metadata.patientId || 'unknown'}`,
            display: 'Patient'
          },
          medicationCodeableConcept: {
            text: medication
          },
          effectiveDateTime: metadata.uploadDate?.toISOString() || new Date().toISOString()
        };

        bundle.entry!.push({
          fullUrl: `urn:uuid:${medStatement.id}`,
          resource: medStatement
        });
      }
    }

    // Add document reference
    this.addDocumentReference(bundle, text, metadata, 'Prescription');
  }

  /**
   * Add discharge summary resources
   */
  private async addDischargeSummaryResources(
    bundle: Bundle,
    text: string,
    entities: TransformationResult['extractedEntities'],
    metadata: any
  ): Promise<void> {
    // Add conditions
    if (entities?.conditions) {
      for (const condition of entities.conditions) {
        const conditionResource: Condition = {
          resourceType: 'Condition',
          id: uuidv4(),
          subject: {
            reference: `Patient/${metadata.patientId || 'unknown'}`,
            display: 'Patient'
          },
          clinicalStatus: {
            coding: [{
              system: 'http://terminology.hl7.org/CodeSystem/condition-clinical',
              code: 'active'
            }]
          },
          code: {
            text: condition
          },
          recordedDate: metadata.uploadDate?.toISOString() || new Date().toISOString()
        };

        bundle.entry!.push({
          fullUrl: `urn:uuid:${conditionResource.id}`,
          resource: conditionResource
        });
      }
    }

    // Add medications
    if (entities?.medications) {
      for (const medication of entities.medications) {
        const medStatement: MedicationStatement = {
          resourceType: 'MedicationStatement',
          id: uuidv4(),
          status: 'active',
          subject: {
            reference: `Patient/${metadata.patientId || 'unknown'}`,
            display: 'Patient'
          },
          medicationCodeableConcept: {
            text: medication
          },
          effectiveDateTime: metadata.uploadDate?.toISOString() || new Date().toISOString()
        };

        bundle.entry!.push({
          fullUrl: `urn:uuid:${medStatement.id}`,
          resource: medStatement
        });
      }
    }

    // Add document reference
    this.addDocumentReference(bundle, text, metadata, 'Discharge Summary');
  }

  /**
   * Add imaging report resources
   */
  private async addImagingResources(
    bundle: Bundle,
    text: string,
    _entities: TransformationResult['extractedEntities'],
    metadata: any
  ): Promise<void> {
    // Create DiagnosticReport for imaging
    const diagnosticReport: DiagnosticReport = {
      resourceType: 'DiagnosticReport',
      id: uuidv4(),
      status: 'final',
      code: {
        coding: [{
          system: 'http://loinc.org',
          code: '18748-4',
          display: 'Diagnostic imaging study'
        }]
      },
      effectiveDateTime: metadata.uploadDate?.toISOString() || new Date().toISOString(),
      issued: new Date().toISOString(),
      conclusion: this.extractConclusion(text)
    };

    bundle.entry!.push({
      fullUrl: `urn:uuid:${diagnosticReport.id}`,
      resource: diagnosticReport
    });

    // Add document reference
    this.addDocumentReference(bundle, text, metadata, 'Imaging Report');
  }

  /**
   * Add clinical note resources
   */
  private async addClinicalNoteResources(
    bundle: Bundle,
    text: string,
    entities: TransformationResult['extractedEntities'],
    metadata: any
  ): Promise<void> {
    // Add all extracted entities as appropriate resources
    
    // Add conditions
    if (entities?.conditions) {
      for (const condition of entities.conditions) {
        const conditionResource: Condition = {
          resourceType: 'Condition',
          id: uuidv4(),
          subject: {
            reference: `Patient/${metadata.patientId || 'unknown'}`,
            display: 'Patient'
          },
          clinicalStatus: {
            coding: [{
              system: 'http://terminology.hl7.org/CodeSystem/condition-clinical',
              code: 'active'
            }]
          },
          code: {
            text: condition
          },
          recordedDate: metadata.uploadDate?.toISOString() || new Date().toISOString()
        };

        bundle.entry!.push({
          fullUrl: `urn:uuid:${conditionResource.id}`,
          resource: conditionResource
        });
      }
    }

    // Add vital signs
    if (entities?.vitals) {
      for (const vital of entities.vitals) {
        const observation = this.createObservation(vital);
        bundle.entry!.push({
          fullUrl: `urn:uuid:${observation.id}`,
          resource: observation
        });
      }
    }

    // Add document reference
    this.addDocumentReference(bundle, text, metadata, 'Clinical Note');
  }

  /**
   * Add insurance resources
   */
  private async addInsuranceResources(
    bundle: Bundle,
    text: string,
    _entities: TransformationResult['extractedEntities'],
    metadata: any
  ): Promise<void> {
    // Extract insurance information from text
    const insuranceInfo = this.extractInsuranceInfo(text);

    if (insuranceInfo.organizationName) {
      const organization: Organization = {
        resourceType: 'Organization',
        id: uuidv4(),
        name: insuranceInfo.organizationName,
        identifier: insuranceInfo.memberId ? [{
          system: 'http://example.org/insurance-member-id',
          value: insuranceInfo.memberId
        }] : undefined
      };

      bundle.entry!.push({
        fullUrl: `urn:uuid:${organization.id}`,
        resource: organization
      });
    }

    // Add document reference
    this.addDocumentReference(bundle, text, metadata, 'Insurance Card');
  }

  /**
   * Add generic document reference for unknown document types
   */
  private async addGenericDocumentReference(
    bundle: Bundle,
    text: string,
    metadata: any
  ): Promise<void> {
    this.addDocumentReference(bundle, text, metadata, 'Clinical Document');
  }

  /**
   * Create a DocumentReference resource
   */
  private addDocumentReference(
    bundle: Bundle,
    text: string,
    metadata: any,
    docType: string
  ): void {
    const documentReference: DocumentReference = {
      resourceType: 'DocumentReference',
      id: uuidv4(),
      status: 'current',
      type: {
        text: docType
      },
      date: metadata.uploadDate?.toISOString() || new Date().toISOString(),
      content: [{
        attachment: {
          contentType: metadata.mimeType || 'text/plain',
          data: Buffer.from(text).toString('base64'),
          title: metadata.fileName
        }
      }]
    };

    bundle.entry!.push({
      fullUrl: `urn:uuid:${documentReference.id}`,
      resource: documentReference
    });
  }

  /**
   * Create an Observation resource from vital sign data
   */
  private createObservation(vital: any): Observation {
    const loincCodes: { [key: string]: { code: string; display: string } } = {
      bloodPressure: { code: '85354-9', display: 'Blood pressure panel' },
      heartRate: { code: '8867-4', display: 'Heart rate' },
      temperature: { code: '8310-5', display: 'Body temperature' },
      respiratoryRate: { code: '9279-1', display: 'Respiratory rate' },
      oxygenSaturation: { code: '59408-5', display: 'Oxygen saturation' },
      weight: { code: '29463-7', display: 'Body weight' },
      height: { code: '8302-2', display: 'Body height' }
    };

    const observation: Observation = {
      resourceType: 'Observation',
      id: uuidv4(),
      status: 'final',
      code: {
        coding: [{
          system: 'http://loinc.org',
          code: loincCodes[vital.type]?.code || '8716-3',
          display: loincCodes[vital.type]?.display || 'Vital signs'
        }]
      },
      effectiveDateTime: new Date().toISOString(),
      valueString: vital.value
    };

    // Special handling for blood pressure (component observations)
    if (vital.type === 'bloodPressure' && vital.value.includes('/')) {
      const [systolic, diastolic] = vital.value.split('/');
      observation.component = [
        {
          code: {
            coding: [{
              system: 'http://loinc.org',
              code: '8480-6',
              display: 'Systolic blood pressure'
            }]
          },
          valueQuantity: {
            value: parseFloat(systolic),
            unit: 'mmHg',
            system: 'http://unitsofmeasure.org',
            code: 'mm[Hg]'
          }
        },
        {
          code: {
            coding: [{
              system: 'http://loinc.org',
              code: '8462-4',
              display: 'Diastolic blood pressure'
            }]
          },
          valueQuantity: {
            value: parseFloat(diastolic),
            unit: 'mmHg',
            system: 'http://unitsofmeasure.org',
            code: 'mm[Hg]'
          }
        }
      ];
      delete observation.valueString;
    }

    return observation;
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

  /**
   * Extract insurance information from text
   */
  private extractInsuranceInfo(text: string): {
    organizationName?: string;
    memberId?: string;
    groupNumber?: string;
  } {
    const info: any = {};

    // Extract insurance company name
    const companyPattern = /(?:insurance company|insurer|carrier):\s*([^\n]+)/i;
    const companyMatch = companyPattern.exec(text);
    if (companyMatch) {
      info.organizationName = companyMatch[1].trim();
    }

    // Extract member ID
    const memberIdPattern = /(?:member id|id number|subscriber id):\s*([A-Z0-9]+)/i;
    const memberMatch = memberIdPattern.exec(text);
    if (memberMatch) {
      info.memberId = memberMatch[1].trim();
    }

    // Extract group number
    const groupPattern = /(?:group number|group #):\s*([A-Z0-9]+)/i;
    const groupMatch = groupPattern.exec(text);
    if (groupMatch) {
      info.groupNumber = groupMatch[1].trim();
    }

    return info;
  }
}

export const fhirTransformer = new FHIRTransformer();