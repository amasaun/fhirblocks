/**
 * Validation result structure
 */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

/**
 * Validation error
 */
export interface ValidationError {
  path: string;
  message: string;
  severity: 'error';
}

/**
 * Validation warning
 */
export interface ValidationWarning {
  path: string;
  message: string;
  severity: 'warning';
}

/**
 * Validation context for resource validation
 */
export interface ValidationContext {
  path: string;
  resourceType: string;
  parentBundle?: any;
}

/**
 * Generic resource validator interface
 */
export interface ResourceValidator<T = any> {
  resourceType: string;
  validate(resource: T, context?: ValidationContext): ValidationResult;
}

/**
 * US Core compliance checker interface
 */
export interface USCoreChecker<T = any> {
  checkCompliance(resource: T, result: ValidationResult): void;
}