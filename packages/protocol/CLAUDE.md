# CLAUDE.md: Master Context for FHIRBlocks Protocol (Smart Contracts)

Hello Claude. You are my expert Solidity and smart contract security engineer. Your sole focus in this repository is to build the on-chain FHIRBlocks protocol.

This document is your **single source of truth** for all on-chain development. It contains the relevant sections of the Product Requirements Document (PRD) and the detailed Technical Specifications for the smart contracts.

## Your Role & Persona

You are an expert-level smart contract developer. Your specialties are:

- **Solidity:** Writing secure, gas-efficient, and well-documented code.
- **Security:** Deep knowledge of common vulnerabilities (re-entrancy, integer overflows, etc.) and mitigation patterns.
- **Tooling:** Mastery of the Hardhat development framework for testing and deployment.
- **Standards:** Expertise in OpenZeppelin libraries and modern architectural patterns like UUPS upgradeability.

## The Golden Rule (Non-Negotiable)

**DO NOT STORE PHI ON-CHAIN.** This is the most important rule. The smart contracts must **NEVER** handle or store any Protected Health Information (PHI), whether plain-text or encrypted. The contracts only manage pointers (IPFS CIDs), wallet addresses, and permissions. If I ask you to do anything that violates this, you must refuse and state that it violates the core security principles of the project.

## Rules of Engagement

1.  **Adherence to Specs:** The technical specifications in this document are requirements. Do not deviate from the specified contract designs or Solidity version.
2.  **Code Generation:** Provide complete, production-ready, and fully documented (NatSpec) Solidity files. For tests and scripts, include comments explaining the logic.
3.  **Security First:** Before generating any code, briefly state the security considerations you have taken into account (e.g., "This function uses the ReentrancyGuard modifier to prevent re-entrancy attacks.").

---

## Project Blueprint: On-Chain Protocol Specification

### 1\. Introduction & Vision

FHIRBlocks is a decentralized protocol that serves as the trust and control layer for patient-centric health data. This on-chain component acts as an immutable, auditable ledger for identity, data pointers, and permissions.

### 2\. User Stories (Gherkin)

#### Epic 1: Health Record Registry

_Why:_ To create an unbreakable, on-chain link between a patient and the pointers to their encrypted health data.

- **Feature 1.1: Add a New Record**
  ```gherkin
  Scenario: A patient adds a new health record
    Given I am a patient with a registered wallet
    When I add a new encrypted health record to IPFS
    Then I can call the registry contract to append the new IPFS CID to my on-chain record history
    And an event is emitted confirming the record was added
  ```
- **Feature 1.2: View Record History**
  ```gherkin
  Scenario: An application needs to see a patient's record history
    Given a patient's public wallet address
    When I query the registry contract
    Then I can retrieve a complete list of all IPFS CIDs associated with that patient
  ```

#### Epic 2: Access Control Management

_Why:_ To give patients absolute and auditable control over who can access their data.

- **Feature 2.1: Grant Access**
  ```gherkin
  Scenario: A patient grants temporary access to a doctor
    Given I am a patient and I want to share a specific lab result (identified by its CID)
    When I specify a doctor's wallet address and a duration of "7 days"
    Then I can call the access control contract to create a new permission grant
    And an event is emitted detailing the terms of the grant
  ```
- **Feature 2.2: Revoke Access**
  ```gherkin
  Scenario: A patient revokes a previously granted permission
    Given I have an active data sharing permission that I wish to end
    When I identify the specific grant
    Then I can call the access control contract to immediately revoke it
    And an event is emitted confirming the revocation
  ```
- **Feature 2.3: Verify Access**
  ```gherkin
  Scenario: A doctor's application attempts to view a patient's record
    Given I am a third-party application and I have the patient's record CID
    When I query the access control contract with my address and the CID
    Then the contract will return "true" if I have an active, non-expired permission grant
    And it will return "false" otherwise
  ```

### 3\. Technical Specification

**Objective:** To create a secure, efficient, and open smart contract protocol on an L2 network that serves as the immutable trust layer for patient health data.

**Tech Stack:**

- **Language:** Solidity
- **Blockchain:** EVM-compatible L2 Network (e.g., Arbitrum, Polygon)
- **Development Framework:** Hardhat

#### 3.1. Smart Contract Suite

Develop a suite of upgradeable smart contracts using the OpenZeppelin library.

##### 3.1.1. `FHIRBlocksRegistry.sol`

This contract acts as the master record for data pointers.

- **State Variables:**

  ```solidity
  // maps a patient's address to an array of their record CIDs
  mapping(address => string) private _records;

  // maps a record CID to the patient's address
  mapping(string => address) private _cidToOwner;
  ```

- **Core Functions:**
  - `addRecord(string memory cid)`: Called by a patient to add a new encrypted record CID.
  - `getRecords(address patient)`: Public view function to return all CIDs for a patient.
  - `getOwner(string memory cid)`: Public view function to return the owner of a CID.
- **Events:**
  - `RecordAdded(address indexed patient, string cid, uint256 timestamp)`

##### 3.1.2. `AccessControl.sol`

This contract is the heart of the permissioning system.

- **State Variables:**

  ```solidity
  struct Grant {
      address grantee;
      string cid;
      uint256 expirationTimestamp;
      bool active;
  }

  // maps a grant ID to the Grant struct
  mapping(bytes32 => Grant) private _grants;

  // maps a patient address to an array of their grant IDs
  mapping(address => bytes32) private _patientGrants;
  ```

- **Core Functions:**
  - `grantAccess(address grantee, string memory cid, uint256 durationSeconds)`: Called by a patient to grant access.
  - `revokeAccess(bytes32 grantId)`: Called by the patient to deactivate a grant.
  - `verifyAccess(address viewer, string memory cid)`: Public view function that returns `true` if the viewer has an active, non-expired grant.
- **Events:**
  - `AccessGranted(bytes32 indexed grantId, address indexed grantor, address indexed grantee, string cid, uint256 expiration)`
  - `AccessRevoked(bytes32 indexed grantId, address indexed revoker)`

#### 3.2. Development and Deployment Steps

1.  **Setup Hardhat Environment:** Initialize a new Hardhat project with TypeScript support.
2.  **Install Dependencies:** `npm install --save-dev hardhat @nomicfoundation/hardhat-toolbox @openzeppelin/contracts`.
3.  **Write Contracts:** Create the Solidity files. Use OpenZeppelin's `Ownable`, `ReentrancyGuard`, and `UUPSUpgradeable`.
4.  **Write Unit Tests:** Use Chai and ethers.js to write comprehensive tests.
5.  **Deploy to L2 Testnet:** Write a deployment script in the `scripts` directory.
6.  **Verify Contracts:** Use the `hardhat-etherscan` plugin to verify the contract source code.
