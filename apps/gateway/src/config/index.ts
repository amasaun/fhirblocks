import dotenv from 'dotenv';
import { AppConfig } from '../types';

dotenv.config();

const requiredEnvVars = [
  'PORT',
  'JWT_SECRET',
  'DATABASE_URL',
  'PINATA_JWT',
  'L2_RPC_URL',
  'ACCESS_CONTROL_CONTRACT_ADDRESS'
];

requiredEnvVars.forEach((envVar) => {
  if (!process.env[envVar]) {
    throw new Error(`Missing required environment variable: ${envVar}`);
  }
});

function parseDatabaseUrl(url: string) {
  const parsed = new URL(url);
  return {
    host: parsed.hostname,
    port: parseInt(parsed.port) || 5432,
    database: parsed.pathname.slice(1),
    username: parsed.username,
    password: parsed.password
  };
}

const config: AppConfig = {
  port: parseInt(process.env['PORT'] || '3000'),
  nodeEnv: process.env['NODE_ENV'] || 'development',
  jwtSecret: process.env['JWT_SECRET']!,
  jwtExpiresIn: process.env['JWT_EXPIRES_IN'] || '24h',
  database: parseDatabaseUrl(process.env['DATABASE_URL']!),
  pinataJwt: process.env['PINATA_JWT']!,
  pinataGatewayUrl: process.env['PINATA_GATEWAY_URL'] || 'https://gateway.pinata.cloud',
  l2RpcUrl: process.env['L2_RPC_URL']!,
  accessControlContractAddress: process.env['ACCESS_CONTROL_CONTRACT_ADDRESS']!,
  encryptionKey: process.env['ENCRYPTION_KEY'] || 'default-key-change-in-production',
  logLevel: process.env['LOG_LEVEL'] || 'info',
  ...(process.env['REDIS_HOST'] && { redisHost: process.env['REDIS_HOST'] }),
  redisPort: parseInt(process.env['REDIS_PORT'] || '6379'),
  ...(process.env['REDIS_PASSWORD'] && { redisPassword: process.env['REDIS_PASSWORD'] }),
  ...(process.env['GOOGLE_APPLICATION_CREDENTIALS'] && { googleCloudCredentials: process.env['GOOGLE_APPLICATION_CREDENTIALS'] })
};

export default config;