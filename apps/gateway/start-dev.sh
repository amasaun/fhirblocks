#!/bin/bash

# Development startup script for FHIRBlocks Gateway
# This script starts the backend in development mode with mock/minimal configuration

echo "Starting FHIRBlocks Gateway in development mode..."

# Set environment variables for development
export NODE_ENV=development
export PORT=3001

# Database configuration (using Docker PostgreSQL)
export DB_HOST=localhost
export DB_PORT=5432
export DB_NAME=fhirblocks_db
export DB_USER=postgres
export DB_PASSWORD=postgres123

# Redis configuration (using Docker Redis)
export REDIS_HOST=localhost
export REDIS_PORT=6379

# JWT configuration
export JWT_SECRET=dev-secret-key-not-for-production
export JWT_EXPIRES_IN=7d

# Mock values for required but unused services
export PINATA_JWT=mock-pinata-jwt
export PINATA_GATEWAY_URL=https://gateway.pinata.cloud/ipfs/
export L2_RPC_URL=https://sepolia.infura.io/v3/mock
export ACCESS_CONTROL_CONTRACT_ADDRESS=0x0000000000000000000000000000000000000000
export ENCRYPTION_KEY=mock-encryption-key-32-chars-ok

# Logging
export LOG_LEVEL=debug

# CORS
export CORS_ORIGIN=http://localhost:5173

# Create uploads directory if it doesn't exist
mkdir -p uploads

# Start the development server with tsx
echo "Starting server on port 3001..."
npm run dev