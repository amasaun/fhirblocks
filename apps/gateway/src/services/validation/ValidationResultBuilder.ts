import { ValidationResult, ValidationError, ValidationWarning } from './ValidationTypes';

/**
 * Builder pattern for creating validation results
 * Eliminates repetitive error/warning adding code
 * Cyclomatic Complexity: ~1
 */
export class ValidationResultBuilder {
  private result: ValidationResult;

  constructor() {
    this.result = {
      valid: true,
      errors: [],
      warnings: []
    };
  }

  /**
   * Add validation error
   */
  addError(path: string, message: string): this {
    this.result.errors.push({
      path,
      message,
      severity: 'error'
    });
    this.result.valid = false;
    return this;
  }

  /**
   * Add validation warning
   */
  addWarning(path: string, message: string): this {
    this.result.warnings.push({
      path,
      message,
      severity: 'warning'
    });
    return this;
  }

  /**
   * Add multiple errors
   */
  addErrors(errors: Array<{ path: string; message: string }>): this {
    errors.forEach(error => this.addError(error.path, error.message));
    return this;
  }

  /**
   * Add multiple warnings
   */
  addWarnings(warnings: Array<{ path: string; message: string }>): this {
    warnings.forEach(warning => this.addWarning(warning.path, warning.message));
    return this;
  }

  /**
   * Merge another validation result into this one
   */
  merge(other: ValidationResult, pathPrefix: string = ''): this {
    // Add errors with optional path prefix
    other.errors.forEach(error => {
      this.addError(pathPrefix ? `${pathPrefix}.${error.path}` : error.path, error.message);
    });

    // Add warnings with optional path prefix
    other.warnings.forEach(warning => {
      this.addWarning(pathPrefix ? `${pathPrefix}.${warning.path}` : warning.path, warning.message);
    });

    return this;
  }

  /**
   * Check if field exists and is required
   */
  requireField(obj: any, fieldPath: string, fieldName?: string): this {
    const field = this.getNestedField(obj, fieldPath);
    if (field === undefined || field === null) {
      this.addError(fieldPath, `${fieldName || fieldPath} is required`);
    }
    return this;
  }

  /**
   * Check if field exists and add warning if missing
   */
  recommendField(obj: any, fieldPath: string, fieldName?: string, reason?: string): this {
    const field = this.getNestedField(obj, fieldPath);
    if (field === undefined || field === null) {
      const message = `${fieldName || fieldPath} should be provided` + 
        (reason ? ` (${reason})` : '');
      this.addWarning(fieldPath, message);
    }
    return this;
  }

  /**
   * Validate array field has at least one element
   */
  requireNonEmptyArray(obj: any, fieldPath: string, fieldName?: string): this {
    const field = this.getNestedField(obj, fieldPath);
    if (!Array.isArray(field) || field.length === 0) {
      this.addError(fieldPath, `${fieldName || fieldPath} must have at least one entry`);
    }
    return this;
  }

  /**
   * Build final validation result
   */
  build(): ValidationResult {
    return { ...this.result };
  }

  /**
   * Get current error count
   */
  getErrorCount(): number {
    return this.result.errors.length;
  }

  /**
   * Get current warning count
   */
  getWarningCount(): number {
    return this.result.warnings.length;
  }

  /**
   * Check if validation is currently valid (no errors)
   */
  isValid(): boolean {
    return this.result.valid;
  }

  /**
   * Helper to get nested field from object using dot notation
   */
  private getNestedField(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => {
      return current && current[key] !== undefined ? current[key] : undefined;
    }, obj);
  }

  /**
   * Static factory method for cleaner usage
   */
  static create(): ValidationResultBuilder {
    return new ValidationResultBuilder();
  }
}