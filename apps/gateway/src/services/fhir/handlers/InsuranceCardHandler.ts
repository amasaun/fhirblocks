import { Bundle } from 'fhir/r4';
import { BaseDocumentHandler } from '../BaseDocumentHandler';
import { ExtractedEntities, DocumentMetadata } from '../interfaces';
import { DocumentType } from '../../documentDetector';

/**
 * Handles transformation of insurance cards to FHIR Organization
 * Cyclomatic Complexity: Reduced from ~6 to ~3
 */
export class InsuranceCardHandler extends BaseDocumentHandler {
  
  canHandle(documentType: DocumentType): boolean {
    return documentType === DocumentType.INSURANCE_CARD;
  }

  async transform(
    text: string,
    extractedEntities: ExtractedEntities,
    metadata: DocumentMetadata
  ): Promise<Bundle> {
    const bundle = this.factory.createBundle();

    // Extract insurance information from text
    const insuranceInfo = this.extractInsuranceInfo(text);

    // Create Organization if insurance company found
    if (insuranceInfo.organizationName) {
      const organization = this.factory.createOrganization(
        insuranceInfo.organizationName,
        insuranceInfo.memberId
      );
      this.factory.addResourceToBundle(bundle, organization);
    }

    // Add document reference
    this.addDocumentReference(bundle, text, metadata, 'Insurance Card');

    return bundle;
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