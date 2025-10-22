import { ethers } from 'ethers';
import config from '../config';
import { AccessControlVerification } from '../types';
import logger from '../utils/logger';

const ACCESS_CONTROL_ABI = [
  "function verifyAccess(address requester, string memory recordCid) view returns (bool)"
];

class BlockchainService {
  private provider: ethers.JsonRpcProvider;
  private accessControlContract: ethers.Contract;

  constructor() {
    this.provider = new ethers.JsonRpcProvider(config.l2RpcUrl);
    this.accessControlContract = new ethers.Contract(
      config.accessControlContractAddress,
      ACCESS_CONTROL_ABI,
      this.provider
    );
  }

  async verifyAccess(
    requesterAddress: string,
    recordCid: string,
    recordOwnerAddress: string
  ): Promise<AccessControlVerification> {
    try {
      logger.info('Verifying access on-chain', {
        requesterAddress,
        recordCid,
        recordOwnerAddress
      });

      const hasAccess = await this.accessControlContract?.['verifyAccess']?.(
        requesterAddress,
        recordCid
      ) || false;

      logger.info('Access verification result', {
        hasAccess,
        requesterAddress,
        recordCid
      });

      return {
        hasAccess,
        requesterAddress,
        recordOwnerAddress
      };
    } catch (error) {
      logger.error('Failed to verify access on-chain', {
        error,
        requesterAddress,
        recordCid
      });
      
      return {
        hasAccess: false,
        requesterAddress,
        recordOwnerAddress
      };
    }
  }

  async getBlockNumber(): Promise<number> {
    try {
      return await this.provider.getBlockNumber();
    } catch (error) {
      logger.error('Failed to get block number', { error });
      throw new Error('Failed to connect to blockchain network');
    }
  }
}

export const blockchainService = new BlockchainService();