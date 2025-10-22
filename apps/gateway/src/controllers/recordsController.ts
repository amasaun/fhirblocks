import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import { RecordModel } from '../models/Record';
import { UserModel } from '../models/User';
import { ipfsService } from '../services/ipfsService';
import { blockchainService } from '../services/blockchainService';
import { createError } from '../middleware/errorHandler';
import logger from '../utils/logger';

export const getRecords = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const user = req.user!;
    const recordModel = new RecordModel();
    const records = await recordModel.findByUserId(user.id);

    const sanitizedRecords = records.map(record => ({
      id: record.id,
      ipfsCid: record.ipfsCid,
      name: record.name,
      recordType: record.recordType,
      originalFilename: record.originalFilename,
      mimeType: record.mimeType,
      fileSize: record.fileSize,
      createdAt: record.createdAt
    }));

    res.json({
      success: true,
      data: sanitizedRecords
    });
  } catch (error) {
    next(error);
  }
};

export const getRecordByCid = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { cid } = req.params;
    const requester = req.user!;

    if (!cid) {
      throw createError('CID parameter is required', 400);
    }

    logger.info('Retrieving record by CID', {
      cid,
      requesterId: requester.id,
      requesterAddress: requester.walletAddress
    });

    const recordModel = new RecordModel();
    const record = await recordModel.findByCid(cid);
    if (!record) {
      throw createError('Record not found', 404);
    }

    const userModel = new UserModel();
    const recordOwner = await userModel.findById(record.userId);
    if (!recordOwner) {
      throw createError('Record owner not found', 404);
    }

    const accessVerification = await blockchainService.verifyAccess(
      requester.walletAddress,
      cid,
      recordOwner.walletAddress
    );

    if (!accessVerification.hasAccess) {
      logger.warn('Access denied for record retrieval', {
        cid,
        requesterId: requester.id,
        requesterAddress: requester.walletAddress,
        recordOwnerId: recordOwner.id
      });
      throw createError('Access denied', 403);
    }

    logger.info('Access verified, retrieving file from IPFS', {
      cid,
      requesterId: requester.id
    });

    const fileBuffer = await ipfsService.retrieveFile(cid);

    res.set({
      'Content-Type': record.mimeType || 'application/octet-stream',
      'Content-Length': fileBuffer.length.toString(),
      'Content-Disposition': `attachment; filename="${record.originalFilename || cid}"`,
      'X-Record-Name': record.name,
      'X-Record-Type': record.recordType
    });

    res.send(fileBuffer);
  } catch (error) {
    next(error);
  }
};