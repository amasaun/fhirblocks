import { DiagnosticReport } from 'fhir/r4';
import { BaseResourceValidator } from '../BaseResourceValidator';
import { ValidationResultBuilder, ValidationContext } from '../ValidationTypes';

/**
 * DiagnosticReport resource validator
 * Cyclomatic Complexity: Reduced from ~8 to ~3
 */
export class DiagnosticReportValidator extends BaseResourceValidator<DiagnosticReport> {
  readonly resourceType = 'DiagnosticReport';

  protected validateResource(
    report: DiagnosticReport, 
    builder: ValidationResultBuilder,
    context?: ValidationContext
  ): void {
    // Required fields
    builder
      .requireField(report, 'status', 'DiagnosticReport status')
      .requireField(report, 'code', 'DiagnosticReport code');

    // Validate code structure
    if (report.code) {
      this.validateCoding(report.code.coding, builder, 'code.coding');
    }

    // Validate status
    if (report.status) {
      this.validateStatus(report.status, builder);
    }

    // US Core requirements
    this.validateUSCoreRequirements(report, builder);

    // Validate result references
    if (report.result) {
      this.validateResults(report.result, builder);
    }
  }

  /**
   * Validate diagnostic report status
   */
  private validateStatus(status: string, builder: ValidationResultBuilder): void {
    const validStatuses = [
      'registered', 'partial', 'preliminary', 'final', 
      'amended', 'corrected', 'appended', 'cancelled', 
      'entered-in-error', 'unknown'
    ];
    
    if (!validStatuses.includes(status)) {
      builder.addWarning('status', `Status should be one of: ${validStatuses.join(', ')}`);
    }
  }

  /**
   * Validate US Core requirements
   */
  private validateUSCoreRequirements(report: DiagnosticReport, builder: ValidationResultBuilder): void {
    // US Core requires effective[x]
    if (!report.effectiveDateTime && !report.effectivePeriod) {
      builder.addWarning('effective[x]', 
        'DiagnosticReport should have effectiveDateTime or effectivePeriod (US Core requirement)');
    }

    // Subject is commonly required
    builder.recommendField(report, 'subject', 'Subject reference', 'identifies report owner');

    // Issued date is valuable
    builder.recommendField(report, 'issued', 'Issued date', 'when report was issued');
  }

  /**
   * Validate result references
   */
  private validateResults(results: any[], builder: ValidationResultBuilder): void {
    results.forEach((result, index) => {
      this.validateReference(result, builder, `result[${index}]`);
    });
  }
}