const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("FHIRBlocks Integration Tests", function () {
  let registry;
  let accessControl;
  let providerRegistry;
  let owner;
  let verifier;
  let patient1;
  let patient2;
  let doctor1;
  let doctor2;
  let specialist;
  let hospital;
  let lab;

  // Test data
  const validCID1 = "QmYwAPJzv5CZsnAzt8auVZRAdpYtYfxkMpPA8HqDdBGTqE";
  const validCID2 = "QmYwAPJzv5CZsnAzt8auVZRAdpYtYfxkMpPA8HqDdBGTqF";
  const validCID3 = "QmYwAPJzv5CZsnAzt8auVZRAdpYtYfxkMpPA8HqDdBGTqG";
  const validCID4 = "QmYwAPJzv5CZsnAzt8auVZRAdpYtYfxkMpPA8HqDdBGTqH";
  
  const dataHash1 = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("lab results"));
  const dataHash2 = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("encounter notes"));
  const dataHash3 = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("prescription"));
  const dataHash4 = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("imaging scan"));

  const SEVEN_DAYS = 7 * 24 * 60 * 60;
  const THIRTY_DAYS = 30 * 24 * 60 * 60;

  // Provider types enum
  const ProviderType = {
    Doctor: 0,
    Hospital: 1,
    Laboratory: 2,
    Pharmacy: 3,
    Specialist: 4,
    EmergencyServices: 5,
    Other: 6
  };

  beforeEach(async function () {
    [owner, verifier, patient1, patient2, doctor1, doctor2, specialist, hospital, lab] = 
      await ethers.getSigners();

    // Deploy all contracts
    const FHIRBlocksRegistry = await ethers.getContractFactory("FHIRBlocksRegistry");
    registry = await upgrades.deployProxy(FHIRBlocksRegistry, [], {
      initializer: "initialize"
    });
    await registry.deployed();

    const ProviderRegistry = await ethers.getContractFactory("ProviderRegistry");
    providerRegistry = await upgrades.deployProxy(ProviderRegistry, [], {
      initializer: "initialize"
    });
    await providerRegistry.deployed();

    const AccessControl = await ethers.getContractFactory("AccessControl");
    accessControl = await upgrades.deployProxy(
      AccessControl,
      [providerRegistry.address],
      { initializer: "initialize" }
    );
    await accessControl.deployed();

    // Setup provider registry
    await providerRegistry.addVerifier(verifier.address);

    // Register and verify providers
    await providerRegistry.connect(doctor1).registerProvider(
      "Dr. Smith",
      ProviderType.Doctor,
      "MD123456",
      "General Practice",
      "Primary care physician"
    );

    await providerRegistry.connect(doctor2).registerProvider(
      "Dr. Johnson",
      ProviderType.Doctor,
      "MD789012",
      "Internal Medicine",
      "Internal medicine specialist"
    );

    await providerRegistry.connect(specialist).registerProvider(
      "Dr. Wilson",
      ProviderType.Specialist,
      "MD345678",
      "Cardiology",
      "Heart specialist"
    );

    await providerRegistry.connect(hospital).registerProvider(
      "City General Hospital",
      ProviderType.Hospital,
      "HOSP001",
      "General",
      "Full service hospital"
    );

    await providerRegistry.connect(lab).registerProvider(
      "MedLab Diagnostics",
      ProviderType.Laboratory,
      "LAB001",
      "Diagnostics",
      "Medical laboratory"
    );

    // Verify all providers
    await providerRegistry.connect(verifier).verifyProvider(doctor1.address, false);
    await providerRegistry.connect(verifier).verifyProvider(doctor2.address, false);
    await providerRegistry.connect(verifier).verifyProvider(specialist.address, false);
    await providerRegistry.connect(verifier).verifyProvider(hospital.address, true); // Emergency access
    await providerRegistry.connect(verifier).verifyProvider(lab.address, false);
  });

  describe("Complete Patient Journey", function () {
    it("Should handle complete patient data lifecycle", async function () {
      // Step 1: Patient adds initial medical records
      await registry.connect(patient1).addRecord(validCID1, dataHash1, 0); // Lab result
      await registry.connect(patient1).addRecord(validCID2, dataHash2, 1); // Encounter
      
      const records = await registry.getRecords(patient1.address, true);
      expect(records.length).to.equal(2);

      // Step 2: Patient establishes primary care relationship
      await providerRegistry.connect(doctor1).establishPatientRelationship(patient1.address, true);
      
      // Step 3: Patient grants indefinite access to primary care doctor
      await accessControl.connect(patient1).grantAccessIndefinite(
        doctor1.address,
        validCID1,
        "Primary care access"
      );

      await accessControl.connect(patient1).grantAccessIndefinite(
        doctor1.address,
        validCID2,
        "Primary care access"
      );

      // Step 4: Doctor can verify access to both records
      expect(await accessControl.verifyAccess(doctor1.address, patient1.address, validCID1)).to.equal(true);
      expect(await accessControl.verifyAccess(doctor1.address, patient1.address, validCID2)).to.equal(true);

      // Step 5: Doctor refers to specialist and delegates access
      await accessControl.connect(doctor1).delegateAccess(
        specialist.address,
        patient1.address,
        validCID1,
        THIRTY_DAYS,
        "Cardiology referral - lab results needed"
      );

      // Step 6: Specialist can now access the delegated record
      expect(await accessControl.verifyAccess(specialist.address, patient1.address, validCID1)).to.equal(true);
      expect(await accessControl.verifyAccess(specialist.address, patient1.address, validCID2)).to.equal(false);

      // Step 7: Patient adds new record from specialist visit
      await registry.connect(patient1).addRecord(validCID3, dataHash3, 2); // Prescription

      // Step 8: Patient grants temporary access to hospital for procedure
      await accessControl.connect(patient1).grantAccess(
        hospital.address,
        validCID1,
        SEVEN_DAYS,
        "Scheduled procedure"
      );

      // Step 9: Patient revokes specialist's delegated access
      const delegations = await accessControl.getPatientDelegations(patient1.address);
      await accessControl.connect(patient1).revokeDelegation(delegations[0][0]);

      // Step 10: Verify specialist no longer has access
      expect(await accessControl.verifyAccess(specialist.address, patient1.address, validCID1)).to.equal(false);
    });
  });

  describe("Multi-Provider Collaboration", function () {
    beforeEach(async function () {
      // Setup: Patient has multiple records
      await registry.connect(patient1).addRecordBatch(
        [validCID1, validCID2, validCID3],
        [dataHash1, dataHash2, dataHash3],
        [0, 1, 2] // Lab, Encounter, Medication
      );

      // Establish provider relationships
      await providerRegistry.connect(doctor1).establishPatientRelationship(patient1.address, true);
      await providerRegistry.connect(hospital).establishPatientRelationship(patient1.address, false);
    });

    it("Should handle collaborative care scenario", async function () {
      // Primary doctor has full access
      await accessControl.connect(patient1).batchGrantAccess(
        [doctor1.address, doctor1.address, doctor1.address],
        [validCID1, validCID2, validCID3],
        [0, 0, 0], // All indefinite
        ["Primary care", "Primary care", "Primary care"]
      );

      // Hospital gets temporary access for procedure
      await accessControl.connect(patient1).grantAccess(
        hospital.address,
        validCID1,
        SEVEN_DAYS,
        "Pre-procedure labs"
      );

      // Lab adds new test results
      await registry.connect(patient1).addRecord(validCID4, dataHash4, 0);
      
      // Grant lab temporary access to compare results
      await accessControl.connect(patient1).grantAccess(
        lab.address,
        validCID4,
        SEVEN_DAYS,
        "Lab result verification"
      );

      // Doctor delegates to specialist for consultation
      await accessControl.connect(doctor1).delegateAccess(
        specialist.address,
        patient1.address,
        validCID2,
        SEVEN_DAYS,
        "Specialist consultation"
      );

      // Verify all access patterns
      expect(await accessControl.verifyAccess(doctor1.address, patient1.address, validCID1)).to.equal(true);
      expect(await accessControl.verifyAccess(doctor1.address, patient1.address, validCID2)).to.equal(true);
      expect(await accessControl.verifyAccess(doctor1.address, patient1.address, validCID3)).to.equal(true);
      expect(await accessControl.verifyAccess(hospital.address, patient1.address, validCID1)).to.equal(true);
      expect(await accessControl.verifyAccess(lab.address, patient1.address, validCID4)).to.equal(true);
      expect(await accessControl.verifyAccess(specialist.address, patient1.address, validCID2)).to.equal(true);

      // Check provider's patient list
      const [patients, relations] = await providerRegistry.getProviderPatients(doctor1.address, true);
      expect(patients.length).to.equal(1);
      expect(patients[0]).to.equal(patient1.address);
      expect(relations[0].isPrimaryCare).to.equal(true);
    });
  });

  describe("Emergency Access Scenario", function () {
    it("Should handle emergency access properly", async function () {
      // Patient has critical medical records
      await registry.connect(patient1).addRecord(validCID1, dataHash1, 1); // Medical history
      
      // Hospital has emergency provider status
      expect(await providerRegistry.hasEmergencyAccess(hospital.address)).to.equal(true);
      
      // In emergency, patient (or authorized party) grants immediate access
      await accessControl.connect(patient1).grantAccess(
        hospital.address,
        validCID1,
        3600, // 1 hour emergency access
        "Emergency admission"
      );

      expect(await accessControl.verifyAccess(hospital.address, patient1.address, validCID1)).to.equal(true);

      // After emergency, access expires
      await time.increase(3601);
      expect(await accessControl.verifyAccess(hospital.address, patient1.address, validCID1)).to.equal(false);
    });
  });

  describe("Record Updates and Versioning", function () {
    it("Should handle record updates with proper versioning", async function () {
      // Add initial record
      await registry.connect(patient1).addRecord(validCID1, dataHash1, 0);
      
      // Grant access to doctor
      await accessControl.connect(patient1).grantAccessIndefinite(
        doctor1.address,
        validCID1,
        "Primary care"
      );

      // Update record (new version)
      await registry.connect(patient1).updateRecord(validCID1, validCID2, dataHash2);
      
      // Old CID access should still work (historical)
      expect(await accessControl.verifyAccess(doctor1.address, patient1.address, validCID1)).to.equal(true);
      
      // Grant access to new version
      await accessControl.connect(patient1).grantAccessIndefinite(
        doctor1.address,
        validCID2,
        "Updated record access"
      );

      // Check record history
      const records = await registry.getRecords(patient1.address, false);
      expect(records.length).to.equal(2);
      expect(records[0].version).to.equal(1);
      expect(records[0].isActive).to.equal(false);
      expect(records[1].version).to.equal(2);
      expect(records[1].isActive).to.equal(true);
    });
  });

  describe("Provider Suspension and Revocation", function () {
    it("Should handle provider suspension correctly", async function () {
      // Setup: Doctor has access to patient records
      await registry.connect(patient1).addRecord(validCID1, dataHash1, 0);
      await accessControl.connect(patient1).grantAccessIndefinite(
        doctor1.address,
        validCID1,
        "Primary care"
      );

      // Verify initial access
      expect(await accessControl.verifyAccess(doctor1.address, patient1.address, validCID1)).to.equal(true);

      // Suspend provider
      await providerRegistry.connect(verifier).suspendProvider(
        doctor1.address,
        "Under investigation"
      );

      // Access grant still exists but provider is suspended
      expect(await providerRegistry.isVerifiedProvider(doctor1.address)).to.equal(false);
      
      // Note: Access control doesn't automatically revoke on suspension
      // This is by design - patient maintains control
      expect(await accessControl.verifyAccess(doctor1.address, patient1.address, validCID1)).to.equal(true);

      // Patient can choose to revoke if needed
      const [grantIds] = await accessControl.getActiveGrants(patient1.address);
      await accessControl.connect(patient1).revokeAccess(grantIds[0], "Provider suspended");
      
      expect(await accessControl.verifyAccess(doctor1.address, patient1.address, validCID1)).to.equal(false);
    });
  });

  describe("Bulk Operations and Gas Optimization", function () {
    it("Should efficiently handle bulk operations", async function () {
      // Batch add records
      const cids = [validCID1, validCID2, validCID3, validCID4];
      const hashes = [dataHash1, dataHash2, dataHash3, dataHash4];
      const types = [0, 1, 2, 3]; // Different record types

      await registry.connect(patient1).addRecordBatch(cids, hashes, types);

      // Batch grant access to multiple providers
      await accessControl.connect(patient1).batchGrantAccess(
        [doctor1.address, hospital.address, lab.address],
        [validCID1, validCID2, validCID3],
        [0, SEVEN_DAYS, THIRTY_DAYS],
        ["Primary care", "Procedure", "Lab verification"]
      );

      // Verify all grants
      expect(await accessControl.verifyAccess(doctor1.address, patient1.address, validCID1)).to.equal(true);
      expect(await accessControl.verifyAccess(hospital.address, patient1.address, validCID2)).to.equal(true);
      expect(await accessControl.verifyAccess(lab.address, patient1.address, validCID3)).to.equal(true);

      // Get statistics
      const stats = await registry.getPatientStats(patient1.address);
      expect(stats.totalRecords).to.equal(4);
      expect(stats.activeRecords).to.equal(4);
    });
  });

  describe("Data Retrieval Patterns", function () {
    beforeEach(async function () {
      // Setup diverse records over time
      await registry.connect(patient1).addRecord(validCID1, dataHash1, 0); // Lab
      await time.increase(86400); // 1 day
      await registry.connect(patient1).addRecord(validCID2, dataHash2, 1); // Encounter
      await time.increase(86400); // 1 day
      await registry.connect(patient1).addRecord(validCID3, dataHash3, 0); // Lab
      await time.increase(86400); // 1 day
      await registry.connect(patient1).addRecord(validCID4, dataHash4, 2); // Medication
    });

    it("Should retrieve records by type", async function () {
      const labRecords = await registry.getRecordsByType(patient1.address, 0);
      expect(labRecords.length).to.equal(2);
      expect(labRecords[0].cid).to.equal(validCID1);
      expect(labRecords[1].cid).to.equal(validCID3);

      const encounterRecords = await registry.getRecordsByType(patient1.address, 1);
      expect(encounterRecords.length).to.equal(1);
      expect(encounterRecords[0].cid).to.equal(validCID2);
    });

    it("Should retrieve records by time range", async function () {
      const now = await time.latest();
      const twoDaysAgo = now - (2 * 86400);
      
      const recentRecords = await registry.getRecordsByTimeRange(
        patient1.address,
        twoDaysAgo,
        now
      );
      
      expect(recentRecords.length).to.be.at.least(2);
    });

    it("Should handle provider's multi-patient view", async function () {
      // Setup multiple patients for one doctor
      await providerRegistry.connect(doctor1).establishPatientRelationship(patient1.address, true);
      await providerRegistry.connect(doctor1).establishPatientRelationship(patient2.address, false);
      
      const [patients, relations] = await providerRegistry.getProviderPatients(doctor1.address, true);
      expect(patients.length).to.equal(2);
      expect(patients).to.include(patient1.address);
      expect(patients).to.include(patient2.address);
      
      // Check which is primary care
      const primaryCarePatients = relations.filter(r => r.isPrimaryCare);
      expect(primaryCarePatients.length).to.equal(1);
      expect(primaryCarePatients[0].patient).to.equal(patient1.address);
    });
  });

  describe("Security and Edge Cases", function () {
    it("Should prevent unauthorized access patterns", async function () {
      // Patient1 adds record
      await registry.connect(patient1).addRecord(validCID1, dataHash1, 0);
      
      // Patient2 cannot grant access to Patient1's record
      await expect(
        accessControl.connect(patient2).grantAccess(
          doctor1.address,
          validCID1,
          SEVEN_DAYS,
          "Unauthorized"
        )
      ).to.not.be.reverted; // Grant is created but won't provide access
      
      // Doctor still cannot access because Patient2 is not the owner
      expect(await accessControl.verifyAccess(doctor1.address, patient2.address, validCID1)).to.equal(false);
      
      // Verify ownership is correct
      expect(await registry.getOwner(validCID1)).to.equal(patient1.address);
    });

    it("Should handle contract pausing correctly", async function () {
      // Pause all contracts
      await registry.pause();
      await accessControl.pause();
      await providerRegistry.pause();
      
      // All operations should fail
      await expect(
        registry.connect(patient1).addRecord(validCID1, dataHash1, 0)
      ).to.be.revertedWith("Pausable: paused");
      
      await expect(
        accessControl.connect(patient1).grantAccess(doctor1.address, validCID1, SEVEN_DAYS, "Test")
      ).to.be.revertedWith("Pausable: paused");
      
      await expect(
        providerRegistry.connect(doctor2).establishPatientRelationship(patient1.address, true)
      ).to.be.revertedWith("Pausable: paused");
      
      // Unpause and verify operations work
      await registry.unpause();
      await accessControl.unpause();
      await providerRegistry.unpause();
      
      await expect(
        registry.connect(patient1).addRecord(validCID1, dataHash1, 0)
      ).to.not.be.reverted;
    });
  });
});