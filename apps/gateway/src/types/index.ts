export interface User {
  id: string;
  walletAddress: string;
  email?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Record {
  id: string;
  userId: string;
  ipfsCid: string;
  encryptedSymmetricKey: string;
  name: string;
  recordType: 'fhir' | 'document';
  originalFilename?: string;
  mimeType?: string;
  fileSize?: number;
  metadata?: any;
  createdAt: Date;
  updatedAt: Date;
}

import { Request, RequestHandler } from 'express';

export interface AuthenticatedRequest extends Request {
  user?: User;
  file?: Express.Multer.File;
  body: any;
}

export type AuthRequestHandler = RequestHandler<any, any, any, any, { [key: string]: any } & { user?: User; file?: Express.Multer.File }>;

export type RouteHandler = (req: AuthenticatedRequest, res: any, next: any) => Promise<void>;

export interface JWTPayload {
  userId: string;
  walletAddress: string;
  iat?: number;
  exp?: number;
}

export interface IngestSmartRequest {
  fhirBundle: any;
  ipfsCid: string;
  encryptedSymmetricKey: string;
  recordName: string;
}

export interface IngestUploadRequest {
  file: Express.Multer.File;
  recordName: string;
  encryptedSymmetricKey: string;
}

export interface IPFSUploadResponse {
  cid: string;
  size: number;
}

export interface AccessControlVerification {
  hasAccess: boolean;
  requesterAddress: string;
  recordOwnerAddress: string;
}

export interface DatabaseConfig {
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
}

export interface AppConfig {
  port: number;
  nodeEnv: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  database: DatabaseConfig;
  pinataJwt: string;
  pinataGatewayUrl: string;
  l2RpcUrl: string;
  accessControlContractAddress: string;
  encryptionKey: string;
  logLevel: string;
  redisHost?: string;
  redisPort: number;
  redisPassword?: string;
  googleCloudCredentials?: string;
}