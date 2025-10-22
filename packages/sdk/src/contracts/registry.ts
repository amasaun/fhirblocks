/**
 * Wrapper for FHIRBlocksRegistry contract
 */

import { ethers, Contract } from 'ethers';
import { FHIRBlocksRegistryABI } from '@fhirblocks/contracts';

export class RegistryContract {
  private contract: Contract;
  private signer?: ethers.Signer;

  constructor(
    address: string,
    provider: ethers.Provider,
    signer?: ethers.Signer
  ) {
    this.contract = new Contract(address, FHIRBlocksRegistryABI, provider);
    this.signer = signer;
  }

  /**
   * Set signer for write operations
   */
  setSigner(signer: ethers.Signer): void {
    this.signer = signer;
    this.contract = this.contract.connect(signer) as Contract;
  }

  /**
   * Add a new record CID to the registry
   */
  async addRecord(cid: string): Promise<ethers.ContractTransactionResponse> {
    if (!this.signer) {
      throw new Error('Signer required for this operation');
    }

    const contractWithSigner = this.contract.connect(this.signer) as Contract;
    return await contractWithSigner.addRecord(cid);
  }

  /**
   * Get all record CIDs for a patient
   */
  async getRecords(patientAddress: string): Promise<string[]> {
    return await this.contract.getRecords(patientAddress);
  }

  /**
   * Get the owner of a specific record CID
   */
  async getOwner(cid: string): Promise<string> {
    return await this.contract.getOwner(cid);
  }

  /**
   * Listen for RecordAdded events
   */
  onRecordAdded(
    callback: (patient: string, cid: string, timestamp: bigint) => void
  ): void {
    this.contract.on('RecordAdded', callback);
  }

  /**
   * Remove all event listeners
   */
  removeAllListeners(): void {
    this.contract.removeAllListeners();
  }
}
