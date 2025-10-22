import { PatternMatcher, ExtractedEntity } from '../utils/PatternMatcher';
import { VitalSign } from './fhir/interfaces';
import logger from '../utils/logger';

export interface ExtractedEntities {
  vitals: VitalSign[];
  medications: string[];
  conditions: string[];
  allergies: string[];
  procedures: string[];
  demographics: {
    name?: string;
    dateOfBirth?: string;
    gender?: string;
    address?: string;
  };
}

export interface EntityExtractionOptions {
  extractVitals: boolean;
  extractMedications: boolean;
  extractConditions: boolean;
  extractAllergies: boolean;
  extractProcedures: boolean;
  extractDemographics: boolean;
}

/**
 * Medical Entity Service
 * Centralizes all medical entity extraction logic
 * Eliminates duplicate extraction code across transformers
 * 
 * Cyclomatic Complexity: ~5 (extracted from scattered logic across multiple files)
 */
export class MedicalEntityService {
  private patternMatcher: PatternMatcher;

  constructor() {
    this.patternMatcher = new PatternMatcher();
  }

  /**
   * Extract all medical entities from text
   */
  async extractEntities(
    text: string, 
    options: EntityExtractionOptions = this.getDefaultOptions()
  ): Promise<ExtractedEntities> {
    
    logger.debug('Extracting medical entities from text', {
      textLength: text.length,
      options
    });

    const entities: ExtractedEntities = {
      vitals: [],
      medications: [],
      conditions: [],
      allergies: [],
      procedures: [],
      demographics: {}
    };

    // Extract all raw entities using pattern matcher
    const rawEntities = this.patternMatcher.extractEntities(text);

    // Process entities by type
    if (options.extractVitals) {
      entities.vitals = this.processVitalSigns(rawEntities);
    }

    if (options.extractMedications) {
      entities.medications = this.processMedications(rawEntities);
    }

    if (options.extractConditions) {
      entities.conditions = this.processConditions(rawEntities);
    }

    if (options.extractAllergies) {
      entities.allergies = this.processAllergies(rawEntities);
    }

    if (options.extractProcedures) {
      entities.procedures = this.processProcedures(rawEntities);
    }

    if (options.extractDemographics) {
      entities.demographics = this.processDemographics(rawEntities);
    }

    logger.debug('Entity extraction completed', {
      vitalsCount: entities.vitals.length,
      medicationsCount: entities.medications.length,
      conditionsCount: entities.conditions.length,
      allergiesCount: entities.allergies.length,
      proceduresCount: entities.procedures.length,
      hasDemographics: Object.keys(entities.demographics).length > 0
    });

    return entities;
  }

  /**
   * Process vital signs from extracted entities
   */
  private processVitalSigns(entities: ExtractedEntity[]): VitalSign[] {
    const vitals: VitalSign[] = [];
    
    entities
      .filter(e => e.type === 'vital_sign')
      .forEach(entity => {
        const vital = this.parseVitalSign(entity.value, entity.context);
        if (vital) {
          vitals.push(vital);
        }
      });

    return vitals;
  }

  /**
   * Parse individual vital sign
   */
  private parseVitalSign(value: string, context: string): VitalSign | null {
    // Blood pressure
    if (/\d+\/\d+/.test(value)) {
      const [systolic, diastolic] = value.split('/');
      return {
        type: 'blood-pressure',
        systolic: parseInt(systolic),
        diastolic: parseInt(diastolic),
        unit: 'mmHg',
        timestamp: new Date()
      };
    }

    // Temperature
    if (context.toLowerCase().includes('temp') || value.includes('°')) {
      const temp = parseFloat(value.replace(/[^\d.]/g, ''));
      return {
        type: 'body-temperature',
        value: temp,
        unit: value.includes('°F') ? '°F' : '°C',
        timestamp: new Date()
      };
    }

    // Heart rate
    if (context.toLowerCase().includes('heart') || context.toLowerCase().includes('pulse')) {
      const rate = parseInt(value.replace(/[^\d]/g, ''));
      return {
        type: 'heart-rate',
        value: rate,
        unit: 'bpm',
        timestamp: new Date()
      };
    }

    // Weight
    if (context.toLowerCase().includes('weight')) {
      const weight = parseFloat(value.replace(/[^\d.]/g, ''));
      return {
        type: 'body-weight',
        value: weight,
        unit: value.toLowerCase().includes('kg') ? 'kg' : 'lbs',
        timestamp: new Date()
      };
    }

    return null;
  }

  /**
   * Process medications from extracted entities
   */
  private processMedications(entities: ExtractedEntity[]): string[] {
    return entities
      .filter(e => e.type === 'medication')
      .map(e => e.value)
      .filter(med => med.length > 2); // Filter out short false positives
  }

  /**
   * Process conditions from extracted entities
   */
  private processConditions(entities: ExtractedEntity[]): string[] {
    return entities
      .filter(e => e.type === 'condition')
      .map(e => e.value)
      .filter(condition => condition.length > 3); // Filter out short false positives
  }

  /**
   * Process allergies from extracted entities
   */
  private processAllergies(entities: ExtractedEntity[]): string[] {
    return entities
      .filter(e => e.type === 'allergy')
      .map(e => e.value);
  }

  /**
   * Process procedures from extracted entities
   */
  private processProcedures(entities: ExtractedEntity[]): string[] {
    return entities
      .filter(e => e.type === 'procedure')
      .map(e => e.value)
      .filter(procedure => procedure.length > 3); // Filter out short false positives
  }

  /**
   * Process demographics from extracted entities
   */
  private processDemographics(entities: ExtractedEntity[]): ExtractedEntities['demographics'] {
    const demographics: ExtractedEntities['demographics'] = {};

    entities.forEach(entity => {
      switch (entity.type) {
        case 'patient_name':
          demographics.name = entity.value;
          break;
        case 'date_of_birth':
          demographics.dateOfBirth = entity.value;
          break;
        case 'gender':
          demographics.gender = entity.value;
          break;
        case 'address':
          demographics.address = entity.value;
          break;
      }
    });

    return demographics;
  }

  /**
   * Get default extraction options (extract everything)
   */
  private getDefaultOptions(): EntityExtractionOptions {
    return {
      extractVitals: true,
      extractMedications: true,
      extractConditions: true,
      extractAllergies: true,
      extractProcedures: true,
      extractDemographics: true
    };
  }

  /**
   * Validate extracted entities for quality
   */
  validateEntities(entities: ExtractedEntities): { isValid: boolean; issues: string[] } {
    const issues: string[] = [];

    // Check for reasonable vital signs
    entities.vitals.forEach((vital, index) => {
      if (vital.type === 'blood-pressure' && vital.systolic && vital.diastolic) {
        if (vital.systolic > 300 || vital.diastolic > 200) {
          issues.push(`Vital sign ${index}: Blood pressure values seem unrealistic`);
        }
      }
      
      if (vital.type === 'body-temperature' && vital.value) {
        if (vital.value > 150 || vital.value < 50) {
          issues.push(`Vital sign ${index}: Temperature value seems unrealistic`);
        }
      }
    });

    // Check for empty critical sections
    if (entities.vitals.length === 0 && entities.medications.length === 0 && entities.conditions.length === 0) {
      issues.push('No significant medical information extracted');
    }

    return {
      isValid: issues.length === 0,
      issues
    };
  }
}