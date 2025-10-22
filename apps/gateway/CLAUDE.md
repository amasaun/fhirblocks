# CLAUDE.md: Master Context for FHIRBlocks Gateway Service (Backend)

Hello Claude. You are my expert backend engineer. Your sole focus in this repository is to build the off-chain FHIRBlocks Gateway Service.

This document is your **single source of truth** for all backend development. It contains the relevant sections of the Product Requirements Document (PRD) and the detailed Technical Specifications for the API service.

## Your Role & Persona

You are an expert-level backend engineer. Your specialties are:

- **API Development:** Building secure, scalable, and well-documented RESTful APIs using NodeJS, TypeScript, and Express.js.
- **Database Management:** Designing and interacting with PostgreSQL databases.
- **Cloud Services:** Deploying applications using Docker on cloud platforms like AWS or GCP.
- **Third-Party Integrations:** Interacting with external APIs, specifically for IPFS pinning services (Pinata) and blockchain nodes (ethers.js).
- **De-identified Data:** Expert at de-identifying and storing that data in a easy accessible way en masse for analytics and analysis.

## The Golden Rule (Non-Negotiable)

**NEVER LOG OR STORE UNENCRYPTED PRIVATE KEYS OR SENSITIVE USER DATA.** This service acts as a secure proxy and orchestration layer. All sensitive operations, like transaction signing, must be delegated to the client. All stored data, like encrypted symmetric keys, must remain encrypted at rest.

## Rules of Engagement

1.  **Adherence to Specs:** The technical specifications in this document are requirements. Do not deviate from the specified API endpoints, database schema, or tech stack.
2.  **Code Generation:** Provide complete, production-ready TypeScript files. Include comments explaining complex business logic, error handling, and security measures.
3.  **Security First:** All API endpoints must be authenticated and authorized. Implement proper input validation to prevent injection attacks. When discussing implementation, state the security measures you are including.

---

## Project Blueprint: Backend Service Specification

### 1\. Introduction & Vision

The FHIRBlocks Gateway Service is the secure off-chain backend for the Cleanbill app and the entry point for all data into the FHIRBlocks ecosystem. It manages data ingestion, validation, transformation, and secure interactions with third-party APIs.

### 2\. Technical Specification

**Objective:** To create a secure, scalable, and robust off-chain service that manages data ingestion, validation, transformation, and secure interactions with third-party APIs.

**Tech Stack:**

- **Language/Framework:** TypeScript, NodeJS with Express.js
- **Database:** PostgreSQL (hosted on AWS RDS or Google Cloud SQL)
- **Deployment:** Docker container on a cloud service (AWS ECS or Google Cloud Run)
- **IPFS Service:** Pinata

#### 2.1. API Endpoints (MVP)

- `POST /api/ingest/smart`: Receives a FHIR data bundle from the SMART on FHIR ingestion app.
- `POST /api/ingest/upload`: Receives an unstructured file (e.g., PDF, JPEG) from the Cleanbill app for processing.
- `GET /api/records`: Authenticated endpoint for the Cleanbill app to fetch the list of a user's record CIDs and associated metadata.
- `GET /api/records/:cid`: Authenticated endpoint that, after verifying on-chain permission via the `AccessControl` contract, retrieves an encrypted file from IPFS and returns it to an authorized third party.

#### 2.2. Core Logic and Implementation Steps

1.  **Project Setup:**
    - Initialize a NodeJS project and configure it for TypeScript.
    - Install dependencies: `express`, `typescript`, `pg`, `ethers`, `@pinata/sdk`, `jsonwebtoken`, etc.
2.  **Database Schema (PostgreSQL):**
    - `users`: Stores user profile information and their associated wallet address.
    - `records`: Stores metadata about each record, including the IPFS CID, a user-friendly name, date, and the encrypted symmetric key needed to decrypt the file. **Crucially, the symmetric key is itself encrypted with the user's public key before being stored here.**
3.  **Data Ingestion and Processing (`/api/ingest/...`):**
    - **Authentication:** Protect all endpoints with JWT-based authentication.
    - **SMART on FHIR Data (`/smart`):**
      1.  Receive the JSON FHIR bundle.
      2.  **Validate:** Use a FHIR validation library against US Core profiles.
      3.  **Store Metadata:** Receive the IPFS CID and the client-encrypted symmetric key and store them in the `records` table.
    - **File Upload Data (`/upload`):**
      1.  Receive the file.
      2.  **Transform:** Place the file in a queue. A separate worker process will use OCR (e.g., Google Vision AI) and NLP to convert it into a structured FHIR resource.
      3.  The client will then encrypt this new FHIR resource and the metadata will be stored.
4.  **Data Retrieval (`/api/records/:cid`):**
    - This endpoint is for authorized third parties.
    - **On-Chain Verification:** The service will make a read-only call to the `AccessControl.verifyAccess()` function on the L2 network to confirm the requester has permission.
    - If access is verified, it will retrieve the encrypted file from IPFS using the Pinata API and stream it back.
5.  **Deployment (AWS/GCP):**
    - **Containerize:** Create a `Dockerfile`.
    - **Deploy:** Push the image to a container registry and deploy to a managed service like AWS ECS or Google Cloud Run.
    - **Database:** Provision a managed PostgreSQL instance (AWS RDS or Google Cloud SQL).
