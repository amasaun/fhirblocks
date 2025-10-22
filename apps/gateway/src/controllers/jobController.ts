import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import { jobQueueService } from '../services/jobQueue';
import { createError } from '../middleware/errorHandler';
import logger from '../utils/logger';

/**
 * Get job status by ID
 */
export const getJobStatus = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { queueName, jobId } = req.params;
    
    if (!queueName || !jobId) {
      throw createError('Queue name and job ID are required', 400);
    }

    const validQueues = ['document-conversion', 'fhir-validation', 'ipfs-upload'];
    if (!validQueues.includes(queueName)) {
      throw createError(`Invalid queue name. Must be one of: ${validQueues.join(', ')}`, 400);
    }

    const jobStatus = await jobQueueService.getJobStatus(queueName, jobId);
    
    if (!jobStatus) {
      throw createError('Job not found', 404);
    }

    logger.info('Job status retrieved', {
      userId: req.user?.id,
      queueName,
      jobId,
      state: jobStatus.state
    });

    res.json({
      success: true,
      data: jobStatus
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Clean old completed and failed jobs
 */
export const cleanOldJobs = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    // Only allow admin users to clean jobs (you may want to add proper admin check)
    const gracePeriod = parseInt(req.query.gracePeriod as string) || 24 * 60 * 60 * 1000;
    
    await jobQueueService.cleanOldJobs(gracePeriod);
    
    logger.info('Old jobs cleaned', {
      userId: req.user?.id,
      gracePeriod
    });

    res.json({
      success: true,
      message: 'Old jobs cleaned successfully'
    });
  } catch (error) {
    next(error);
  }
};