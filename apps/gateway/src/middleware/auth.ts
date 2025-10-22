import jwt from 'jsonwebtoken';
import { Response, NextFunction } from 'express';
import config from '../config';
import { UserModel } from '../models/User';
import { createError } from './errorHandler';
import { JWTPayload, AuthenticatedRequest } from '../types';
import logger from '../utils/logger';

export const authenticate = async (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw createError('Access token required', 401);
    }

    const token = authHeader.substring(7);
    
    let payload: JWTPayload;
    try {
      payload = jwt.verify(token, config.jwtSecret) as JWTPayload;
    } catch (jwtError) {
      logger.warn('Invalid JWT token', { error: jwtError });
      throw createError('Invalid access token', 401);
    }

    const userModel = new UserModel();
    const user = await userModel.findById(payload.userId);
    if (!user) {
      throw createError('User not found', 401);
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

export const generateToken = (userId: string, walletAddress: string): string => {
  const payload: JWTPayload = {
    userId,
    walletAddress
  };

  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn
  } as jwt.SignOptions);
};