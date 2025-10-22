import { Observation } from 'fhir/r4';
import { BaseResourceValidator } from '../BaseResourceValidator';
import { ValidationResultBuilder, ValidationContext } from '../ValidationTypes';

/**
 * Observation resource validator
 * Cyclomatic Complexity: Reduced from ~12 to ~4
 */
export class ObservationValidator extends BaseResourceValidator<Observation> {
  readonly resourceType = 'Observation';

  protected validateResource(
    observation: Observation, 
    builder: ValidationResultBuilder,
    context?: ValidationContext
  ): void {
    // Required fields
    builder
      .requireField(observation, 'status', 'Observation status')
      .requireField(observation, 'code', 'Observation code');

    // Validate code structure
    if (observation.code) {
      this.validateCoding(observation.code.coding, builder, 'code.coding');
    }

    // US Core requirements
    this.validateUSCoreRequirements(observation, builder);

    // Validate value or dataAbsentReason
    this.validateObservationValue(observation, builder);

    // Validate components if present (for complex observations like BP)
    if (observation.component) {
      this.validateComponents(observation.component, builder);
    }
  }

  /**
   * Validate US Core Observation requirements
   */
  private validateUSCoreRequirements(observation: Observation, builder: ValidationResultBuilder): void {
    // US Core requires effective[x]
    if (!observation.effectiveDateTime && !observation.effectivePeriod) {
      builder.addWarning('effective[x]', 
        'Observation should have effectiveDateTime or effectivePeriod (US Core requirement)');
    }

    // Check for vital signs specific requirements
    this.validateVitalSigns(observation, builder);
  }

  /**
   * Validate observation value or dataAbsentReason
   */
  private validateObservationValue(observation: Observation, builder: ValidationResultBuilder): void {
    const hasValue = observation.valueQuantity || 
                    observation.valueCodeableConcept || 
                    observation.valueString || 
                    observation.valueBoolean ||
                    observation.valueInteger ||
                    observation.valueRange ||
                    observation.valueRatio ||
                    observation.valueSampledData ||
                    observation.valueTime ||
                    observation.valueDateTime ||
                    observation.valuePeriod;

    if (!hasValue && !observation.dataAbsentReason) {
      builder.addWarning('value[x]', 
        'Observation should have either a value or dataAbsentReason');
    }

    // Validate quantity if present
    if (observation.valueQuantity) {
      this.validateQuantity(observation.valueQuantity, builder, 'valueQuantity');
    }
  }

  /**
   * Validate vital signs specific requirements
   */
  private validateVitalSigns(observation: Observation, builder: ValidationResultBuilder): void {
    const isVitalSign = observation.category?.some(cat => 
      cat.coding?.some(coding => 
        coding.system === 'http://terminology.hl7.org/CodeSystem/observation-category' &&
        coding.code === 'vital-signs'
      )
    );

    if (isVitalSign) {
      // Vital signs should use LOINC codes
      const hasLoincCode = observation.code?.coding?.some(coding =>
        coding.system === 'http://loinc.org'
      );

      if (!hasLoincCode) {
        builder.addWarning('code', 
          'Vital sign observations should use LOINC codes (US Core requirement)');
      }

      // Validate specific vital sign LOINC codes
      this.validateVitalSignCodes(observation, builder);
    }
  }

  /**
   * Validate vital sign LOINC codes
   */
  private validateVitalSignCodes(observation: Observation, builder: ValidationResultBuilder): void {
    const standardVitalSignCodes = [
      '8867-4',   // Heart rate
      '8310-5',   // Body temperature  
      '9279-1',   // Respiratory rate
      '59408-5',  // Oxygen saturation
      '29463-7',  // Body weight
      '8302-2',   // Body height
      '85354-9'   // Blood pressure panel
    ];

    const loincCode = observation.code?.coding?.find(coding => 
      coding.system === 'http://loinc.org'
    )?.code;

    if (loincCode && !standardVitalSignCodes.includes(loincCode)) {
      builder.addWarning('code', 
        'Consider using standard vital sign LOINC codes for better interoperability');
    }
  }

  /**
   * Validate observation components (for complex observations)
   */
  private validateComponents(components: any[], builder: ValidationResultBuilder): void {
    components.forEach((component, index) => {
      const path = `component[${index}]`;
      
      if (!component.code) {
        builder.addError(`${path}.code`, 'Component must have a code');
      }

      // Component should have value or dataAbsentReason
      const hasValue = component.valueQuantity || 
                      component.valueCodeableConcept || 
                      component.valueString;

      if (!hasValue && !component.dataAbsentReason) {
        builder.addWarning(`${path}.value[x]`, 
          'Component should have either a value or dataAbsentReason');
      }

      // Validate quantity if present
      if (component.valueQuantity) {
        this.validateQuantity(component.valueQuantity, builder, `${path}.valueQuantity`);
      }
    });
  }
}