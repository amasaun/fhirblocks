import { DocumentReference } from 'fhir/r4';
import { BaseResourceValidator } from '../BaseResourceValidator';
import { ValidationResultBuilder, ValidationContext } from '../ValidationTypes';

/**
 * DocumentReference resource validator
 * Cyclomatic Complexity: Reduced from ~10 to ~4
 */
export class DocumentReferenceValidator extends BaseResourceValidator<DocumentReference> {
  readonly resourceType = 'DocumentReference';

  protected validateResource(
    docRef: DocumentReference, 
    builder: ValidationResultBuilder,
    context?: ValidationContext
  ): void {
    // Required fields
    builder.requireField(docRef, 'status', 'DocumentReference status');

    // Validate content array
    this.validateContent(docRef, builder);

    // US Core recommendations
    this.validateUSCoreRequirements(docRef, builder);

    // Validate status values
    if (docRef.status) {
      this.validateStatus(docRef.status, builder);
    }
  }

  /**
   * Validate content array
   */
  private validateContent(docRef: DocumentReference, builder: ValidationResultBuilder): void {
    builder.requireNonEmptyArray(docRef, 'content', 'Content array');

    if (docRef.content && Array.isArray(docRef.content)) {
      docRef.content.forEach((content, index) => {
        const path = `content[${index}]`;
        
        builder.requireField(content, 'attachment', `${path} attachment`);

        if (content.attachment) {
          this.validateAttachment(content.attachment, builder, `${path}.attachment`);
        }
      });
    }
  }

  /**
   * Validate attachment structure
   */
  private validateAttachment(attachment: any, builder: ValidationResultBuilder, path: string): void {
    // Must have either data, url, or title
    if (!attachment.data && !attachment.url && !attachment.title) {
      builder.addError(path, 'Attachment must have data, url, or title');
    }

    // Content type is recommended
    builder.recommendField(attachment, 'contentType', 'Content type', 'helps with document handling');

    // Size information is helpful
    if (attachment.data && !attachment.size) {
      builder.addWarning(`${path}.size`, 'Consider providing size for base64 data');
    }
  }

  /**
   * Validate document status
   */
  private validateStatus(status: string, builder: ValidationResultBuilder): void {
    const validStatuses = ['current', 'superseded', 'entered-in-error'];
    
    if (!validStatuses.includes(status)) {
      builder.addWarning('status', `Status should be one of: ${validStatuses.join(', ')}`);
    }
  }

  /**
   * Validate US Core requirements
   */
  private validateUSCoreRequirements(docRef: DocumentReference, builder: ValidationResultBuilder): void {
    // Type is recommended
    builder.recommendField(docRef, 'type', 'Document type', 'US Core recommendation');

    // Date is helpful
    builder.recommendField(docRef, 'date', 'Document date', 'helps with document timeline');

    // Subject is commonly required
    builder.recommendField(docRef, 'subject', 'Subject reference', 'identifies document owner');

    // Author information is valuable
    builder.recommendField(docRef, 'author', 'Author information', 'identifies document creator');
  }
}