/**
 * Wrapper for AccessControl contract
 */

import { ethers, Contract } from 'ethers';
import { AccessControlABI } from '@fhirblocks/contracts';

export class AccessControlContract {
  private contract: Contract;
  private signer?: ethers.Signer;

  constructor(
    address: string,
    provider: ethers.Provider,
    signer?: ethers.Signer
  ) {
    this.contract = new Contract(address, AccessControlABI, provider);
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
   * Grant access to a record
   */
  async grantAccess(
    granteeAddress: string,
    cid: string,
    durationSeconds: number
  ): Promise<ethers.ContractTransactionResponse> {
    if (!this.signer) {
      throw new Error('Signer required for this operation');
    }

    const contractWithSigner = this.contract.connect(this.signer) as Contract;
    return await contractWithSigner.grantAccess(granteeAddress, cid, durationSeconds);
  }

  /**
   * Revoke access to a record
   */
  async revokeAccess(grantId: string): Promise<ethers.ContractTransactionResponse> {
    if (!this.signer) {
      throw new Error('Signer required for this operation');
    }

    const contractWithSigner = this.contract.connect(this.signer) as Contract;
    return await contractWithSigner.revokeAccess(grantId);
  }

  /**
   * Verify if an address has access to a record
   */
  async verifyAccess(viewerAddress: string, cid: string): Promise<boolean> {
    return await this.contract.verifyAccess(viewerAddress, cid);
  }

  /**
   * Listen for AccessGranted events
   */
  onAccessGranted(
    callback: (
      grantId: string,
      grantor: string,
      grantee: string,
      cid: string,
      expiration: bigint
    ) => void
  ): void {
    this.contract.on('AccessGranted', callback);
  }

  /**
   * Listen for AccessRevoked events
   */
  onAccessRevoked(
    callback: (grantId: string, revoker: string) => void
  ): void {
    this.contract.on('AccessRevoked', callback);
  }

  /**
   * Remove all event listeners
   */
  removeAllListeners(): void {
    this.contract.removeAllListeners();
  }
}
