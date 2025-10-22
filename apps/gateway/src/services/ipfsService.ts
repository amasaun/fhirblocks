import { PinataSDK } from 'pinata';
import config from '../config';
import { IPFSUploadResponse } from '../types';
import logger from '../utils/logger';

class IPFSService {
  private pinata: PinataSDK;

  constructor() {
    this.pinata = new PinataSDK({
      pinataJwt: config.pinataJwt
    });
  }

  async uploadFile(file: Buffer, filename: string): Promise<IPFSUploadResponse> {
    try {
      const blob = new Blob([file]);
      const fileData = new File([blob], filename);

      const upload = await this.pinata.upload.file(fileData);
      
      logger.info('File uploaded to IPFS', { 
        cid: upload.cid, 
        filename,
        size: file.length 
      });

      return {
        cid: upload.cid,
        size: file.length
      };
    } catch (error) {
      logger.error('Failed to upload file to IPFS', { error, filename });
      throw new Error('Failed to upload file to IPFS');
    }
  }

  async uploadJson(data: any, name: string): Promise<IPFSUploadResponse> {
    try {
      const upload = await this.pinata.upload.json(data, {
        metadata: { name }
      });
      
      logger.info('JSON uploaded to IPFS', { 
        cid: upload.cid, 
        name 
      });

      return {
        cid: upload.cid,
        size: JSON.stringify(data).length
      };
    } catch (error) {
      logger.error('Failed to upload JSON to IPFS', { error, name });
      throw new Error('Failed to upload JSON to IPFS');
    }
  }

  async retrieveFile(cid: string): Promise<Buffer> {
    try {
      const response = await fetch(`${config.pinataGatewayUrl}/ipfs/${cid}`);
      
      if (!response.ok) {
        throw new Error(`Failed to retrieve file: ${response.statusText}`);
      }

      const arrayBuffer = await response.arrayBuffer();
      return Buffer.from(arrayBuffer);
    } catch (error) {
      logger.error('Failed to retrieve file from IPFS', { error, cid });
      throw new Error('Failed to retrieve file from IPFS');
    }
  }
}

export const ipfsService = new IPFSService();