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
import { VitalSign, ResourceContext } from './interfaces';

/**
 * Factory for creating FHIR resources with consistent structure
 * Eliminates duplicate resource creation code across handlers
 */
export class FHIRResourceFactory {
  
  /**
   * Create a base FHIR Bundle
   */
  createBundle(): Bundle {
    return {
      resourceType: 'Bundle',
      id: uuidv4(),
      type: 'document',
      timestamp: new Date().toISOString(),
      entry: []
    };
  }

  /**
   * Create DocumentReference resource
   */
  createDocumentReference(
    text: string,
    context: ResourceContext,
    docType: string
  ): DocumentReference {
    return {
      resourceType: 'DocumentReference',
      id: uuidv4(),
      status: 'current',
      type: {
        text: docType
      },
      date: context.uploadDate.toISOString(),
      content: [{
        attachment: {
          contentType: 'text/plain',
          data: Buffer.from(text).toString('base64'),
          title: context.fileName
        }
      }]
    };
  }

  /**
   * Create Observation resource from vital sign
   */
  createObservation(vital: VitalSign, context: ResourceContext): Observation {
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
      effectiveDateTime: context.uploadDate.toISOString(),
      valueString: vital.value
    };

    // Special handling for blood pressure components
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
   * Create MedicationStatement resource
   */
  createMedicationStatement(
    medication: string, 
    context: ResourceContext
  ): MedicationStatement {
    return {
      resourceType: 'MedicationStatement',
      id: uuidv4(),
      status: 'active',
      subject: {
        reference: `Patient/${context.patientId || 'unknown'}`,
        display: 'Patient'
      },
      medicationCodeableConcept: {
        text: medication
      },
      effectiveDateTime: context.uploadDate.toISOString()
    };
  }

  /**
   * Create Condition resource
   */
  createCondition(condition: string, context: ResourceContext): Condition {
    return {
      resourceType: 'Condition',
      id: uuidv4(),
      subject: {
        reference: `Patient/${context.patientId || 'unknown'}`,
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
      recordedDate: context.uploadDate.toISOString()
    };
  }

  /**
   * Create DiagnosticReport for lab results
   */
  createLabDiagnosticReport(context: ResourceContext): DiagnosticReport {
    return {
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
      effectiveDateTime: context.uploadDate.toISOString(),
      issued: new Date().toISOString()
    };
  }

  /**
   * Create DiagnosticReport for imaging
   */
  createImagingDiagnosticReport(
    context: ResourceContext, 
    conclusion?: string
  ): DiagnosticReport {
    return {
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
      effectiveDateTime: context.uploadDate.toISOString(),
      issued: new Date().toISOString(),
      conclusion
    };
  }

  /**
   * Create Organization resource
   */
  createOrganization(
    name: string, 
    memberId?: string
  ): Organization {
    return {
      resourceType: 'Organization',
      id: uuidv4(),
      name,
      identifier: memberId ? [{
        system: 'http://example.org/insurance-member-id',
        value: memberId
      }] : undefined
    };
  }

  /**
   * Add resource to bundle with proper reference
   */
  addResourceToBundle(bundle: Bundle, resource: any): string {
    const fullUrl = `urn:uuid:${resource.id}`;
    
    if (!bundle.entry) {
      bundle.entry = [];
    }
    
    bundle.entry.push({
      fullUrl,
      resource
    });
    
    return fullUrl;
  }

  /**
   * Link observation to diagnostic report
   */
  linkObservationToReport(
    diagnosticReport: DiagnosticReport, 
    observationId: string
  ): void {
    if (!diagnosticReport.result) {
      diagnosticReport.result = [];
    }
    
    diagnosticReport.result.push({
      reference: `urn:uuid:${observationId}`
    });
  }
}