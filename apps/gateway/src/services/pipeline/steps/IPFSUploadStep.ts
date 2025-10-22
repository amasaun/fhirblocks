import { PipelineStep, PipelineContext } from '../JobPipeline';
import { ipfsService } from '../../ipfsService';
import { FHIRValidationData } from './FHIRValidationStep';

/**
 * Data after IPFS upload
 */
export interface IPFSUploadData extends FHIRValidationData {
  ipfsCid?: string;
}

/**
 * IPFS upload pipeline step
 * Uploads FHIR bundle to IPFS and gets CID
 * 
 * Cyclomatic Complexity: ~2 (isolated responsibility)
 */
export class IPFSUploadStep implements PipelineStep<FHIRValidationData, IPFSUploadData> {
  readonly name = 'IPFS Upload';
  readonly expectedDuration = 25; // 25% of total pipeline (network operation)

  async execute(
    data: FHIRValidationData,
    context: PipelineContext
  ): Promise<IPFSUploadData> {
    
    if (!data.fhirBundle) {
      throw new Error('No FHIR bundle available for IPFS upload');
    }

    // Upload FHIR bundle to IPFS
    const ipfsResult = await ipfsService.uploadJSON(
      data.fhirBundle,
      `${data.fileName}_fhir.json`
    );

    // Add IPFS CID to pipeline data
    return {
      ...data,
      ipfsCid: ipfsResult.cid
    };
  }
}