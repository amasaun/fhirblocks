const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("Family Management Integration Tests", function () {
  let familyRegistry;
  let fhirRegistry;
  let accessControl;
  let providerRegistry;
  let owner;
  let notary;
  let parent;
  let child1;
  let child2;
  let grandparent;
  let doctor;
  let specialist;

  // Test data
  const validCID1 = "QmYwAPJzv5CZsnAzt8auVZRAdpYtYfxkMpPA8HqDdBGTqE";
  const validCID2 = "QmYwAPJzv5CZsnAzt8auVZRAdpYtYfxkMpPA8HqDdBGTqF";
  const validCID3 = "QmYwAPJzv5CZsnAzt8auVZRAdpYtYfxkMpPA8HqDdBGTqG";
  const validCID4 = "QmYwAPJzv5CZsnAzt8auVZRAdpYtYfxkMpPA8HqDdBGTqH";
  
  const dataHash1 = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("child medical history"));
  const dataHash2 = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("parent medical history"));
  const dataHash3 = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("grandparent medical history"));

  const ONE_DAY = 24 * 60 * 60;
  const EIGHTEEN_YEARS = 18 * 365 * ONE_DAY;
  const SEVEN_DAYS = 7 * ONE_DAY;

  const GuardianType = {
    Parent: 0,
    LegalGuardian: 1,
    PowerOfAttorney: 2,
    Healthcare: 3,
    Temporary: 4,
    Emergency: 5
  };

  beforeEach(async function () {
    [owner, notary, parent, child1, child2, grandparent, doctor, specialist] = await ethers.getSigners();

    // Deploy all contracts
    const FHIRBlocksRegistry = await ethers.getContractFactory("FHIRBlocksRegistry");
    fhirRegistry = await upgrades.deployProxy(FHIRBlocksRegistry, [ethers.constants.AddressZero], {
      initializer: "initialize"
    });
    await fhirRegistry.deployed();

    const ProviderRegistry = await ethers.getContractFactory("ProviderRegistry");
    providerRegistry = await upgrades.deployProxy(ProviderRegistry, [], {
      initializer: "initialize"
    });
    await providerRegistry.deployed();

    const AccessControl = await ethers.getContractFactory("AccessControl");
    accessControl = await upgrades.deployProxy(AccessControl, [
      providerRegistry.address,
      ethers.constants.AddressZero  // family registry (will update later)
    ], {
      initializer: "initialize"
    });
    await accessControl.deployed();

    const FamilyRegistry = await ethers.getContractFactory("FamilyRegistry");
    familyRegistry = await upgrades.deployProxy(FamilyRegistry, [
      fhirRegistry.address,
      accessControl.address
    ], {
      initializer: "initialize"
    });
    await familyRegistry.deployed();

    // Update contract addresses for cross-contract integration
    await fhirRegistry.updateFamilyRegistry(familyRegistry.address);
    await accessControl.updateContractAddresses(
      providerRegistry.address,
      familyRegistry.address
    );

    // Setup authorized notary
    await familyRegistry.addAuthorizedNotary(notary.address);

    // Register and verify healthcare providers
    await providerRegistry.addVerifier(owner.address);
    
    await providerRegistry.connect(doctor).registerProvider(
      "Dr. Smith",
      0, // Doctor
      "MD123456",
      "Pediatrics",
      "Children's doctor"
    );

    await providerRegistry.connect(specialist).registerProvider(
      "Dr. Wilson",
      4, // Specialist
      "MD789012",
      "Genetics",
      "Genetic counselor"
    );

    await providerRegistry.verifyProvider(doctor.address, false);
    await providerRegistry.verifyProvider(specialist.address, false);
  });

  describe("Multi-Generational Family Setup", function () {
    beforeEach(async function () {
      const currentTime = await time.latest();
      
      // Setup three generations
      // Grandparent (born 70 years ago)
      const grandparentBirth = currentTime - (70 * 365 * ONE_DAY);
      
      // Parent (born 40 years ago)
      const parentBirth = currentTime - (40 * 365 * ONE_DAY);
      
      // Child1 (born 10 years ago - minor)
      const child1Birth = currentTime - (10 * 365 * ONE_DAY);
      
      // Child2 (born 20 years ago - adult)
      const child2Birth = currentTime - (20 * 365 * ONE_DAY);

      // Establish family relationships
      await familyRegistry.connect(grandparent).addFamilyMember(
        parent.address,
        "child",
        parentBirth,
        "My child",
        true
      );

      await familyRegistry.connect(parent).addFamilyMember(
        child1.address,
        "child",
        child1Birth,
        "My youngest",
        true
      );

      await familyRegistry.connect(parent).addFamilyMember(
        child2.address,
        "child",
        child2Birth,
        "My oldest",
        true
      );

      // Establish guardianship for minor child
      await familyRegistry.connect(parent).establishGuardianship(
        child1.address,
        GuardianType.Parent,
        0, // Permanent
        "Parent-child relationship",
        7 // All permissions
      );
    });

    it("Should handle complete family medical history lifecycle", async function () {
      // Step 1: Grandparent adds their medical history
      await fhirRegistry.connect(grandparent).addRecord(validCID1, dataHash3, 1); // Medical history
      
      // Step 2: Parent adds their medical history
      await fhirRegistry.connect(parent).addRecord(validCID2, dataHash2, 1); // Medical history
      
      // Step 3: Parent adds records for minor child (as guardian)
      await fhirRegistry.connect(parent).addRecordAsGuardian(
        child1.address,
        validCID3,
        dataHash1,
        0 // Lab result
      );

      // Step 4: Verify parent can manage child's records
      expect(await familyRegistry.isActiveGuardian(parent.address, child1.address)).to.equal(true);
      
      const child1Records = await fhirRegistry.getRecords(child1.address, true);
      expect(child1Records.length).to.equal(1);

      // Step 5: Parent grants doctor access to child's records (as guardian)
      await accessControl.connect(parent).grantAccessAsGuardian(
        child1.address,
        doctor.address,
        validCID3,
        SEVEN_DAYS,
        "Pediatric consultation"
      );

      // Verify doctor has access
      expect(await accessControl.verifyAccessWithGuardian(
        doctor.address,
        child1.address,
        validCID3
      )).to.equal(true);
    });

    it("Should handle inheritance across multiple generations", async function () {
      // Setup medical records for all generations
      await fhirRegistry.connect(grandparent).addRecord(validCID1, dataHash3, 1);
      await fhirRegistry.connect(parent).addRecord(validCID2, dataHash2, 1);
      await fhirRegistry.connect(parent).addRecordAsGuardian(child1.address, validCID3, dataHash1, 0);

      // Setup inheritance rules
      await familyRegistry.connect(grandparent).setInheritanceRules(
        [parent.address, child1.address, child2.address],
        "Family medical history inheritance"
      );

      await familyRegistry.connect(parent).setInheritanceRules(
        [child1.address, child2.address],
        "Parent to children inheritance"
      );

      // Trigger inheritance for grandparent
      await familyRegistry.connect(notary).triggerInheritance(
        grandparent.address,
        "Death Certificate #001"
      );

      // Children inherit grandparent's records
      await familyRegistry.connect(child1).transferRecordOwnership(
        grandparent.address,
        child1.address,
        [validCID1],
        "Inheritance from grandparent"
      );

      await familyRegistry.connect(child2).transferRecordOwnership(
        grandparent.address,
        child2.address,
        [validCID1],
        "Inheritance from grandparent"
      );

      // Verify inheritance
      expect(await familyRegistry.hasInheritedFrom(grandparent.address, child1.address)).to.equal(true);
      expect(await familyRegistry.hasInheritedFrom(grandparent.address, child2.address)).to.equal(true);

      // Check inherited records
      const child1Inherited = await fhirRegistry.getInheritedRecords(child1.address, grandparent.address);
      expect(child1Inherited.length).to.equal(1);
      expect(child1Inherited[0]).to.equal(validCID1);
    });
  });

  describe("Guardian Access Management", function () {
    beforeEach(async function () {
      await familyRegistry.connect(parent).establishGuardianship(
        child1.address,
        GuardianType.Parent,
        0,
        "Parent-child",
        7
      );

      await fhirRegistry.connect(parent).addRecordAsGuardian(
        child1.address,
        validCID1,
        dataHash1,
        0
      );
    });

    it("Should allow guardian to grant and revoke access", async function () {
      // Guardian grants access
      const grantId = await accessControl.connect(parent).callStatic.grantAccessAsGuardian(
        child1.address,
        doctor.address,
        validCID1,
        SEVEN_DAYS,
        "Medical consultation"
      );

      await accessControl.connect(parent).grantAccessAsGuardian(
        child1.address,
        doctor.address,
        validCID1,
        SEVEN_DAYS,
        "Medical consultation"
      );

      // Verify access granted
      expect(await accessControl.verifyAccess(doctor.address, child1.address, validCID1)).to.equal(true);

      // Guardian revokes access
      await accessControl.connect(parent).revokeAccess(grantId, "No longer needed");

      // Verify access revoked
      expect(await accessControl.verifyAccess(doctor.address, child1.address, validCID1)).to.equal(false);
    });

    it("Should allow guardian to grant indefinite access", async function () {
      await accessControl.connect(parent).grantAccessAsGuardianIndefinite(
        child1.address,
        doctor.address,
        validCID1,
        "Primary care physician"
      );

      // Verify indefinite access
      expect(await accessControl.verifyAccess(doctor.address, child1.address, validCID1)).to.equal(true);

      // Fast forward time - access should still be valid
      await time.increase(365 * ONE_DAY); // 1 year
      expect(await accessControl.verifyAccess(doctor.address, child1.address, validCID1)).to.equal(true);
    });

    it("Should verify guardian access directly", async function () {
      // Guardian should have direct access to ward's records
      expect(await accessControl.verifyAccessWithGuardian(
        parent.address,
        child1.address,
        validCID1
      )).to.equal(true);

      // Non-guardian should not have access
      expect(await accessControl.verifyAccessWithGuardian(
        specialist.address,
        child1.address,
        validCID1
      )).to.equal(false);
    });
  });

  describe("Coming of Age Transition", function () {
    beforeEach(async function () {
      // Setup child who is almost 18
      const currentTime = await time.latest();
      const childBirth = currentTime - (17 * 365 * ONE_DAY + 11 * 30 * ONE_DAY); // 17 years 11 months

      await familyRegistry.connect(parent).addFamilyMember(
        child1.address,
        "child",
        childBirth,
        "Almost adult child",
        true
      );

      await familyRegistry.connect(parent).establishGuardianship(
        child1.address,
        GuardianType.Parent,
        0,
        "Parent-child",
        7
      );

      // Parent adds medical records for child
      await fhirRegistry.connect(parent).addRecordAsGuardian(
        child1.address,
        validCID1,
        dataHash1,
        0
      );

      await fhirRegistry.connect(parent).addRecordAsGuardian(
        child1.address,
        validCID2,
        dataHash1,
        1
      );
    });

    it("Should transition guardianship when child reaches majority", async function () {
      // Verify parent is currently guardian
      expect(await familyRegistry.isActiveGuardian(parent.address, child1.address)).to.equal(true);

      // Fast forward to 18th birthday
      await time.increase(2 * 30 * ONE_DAY); // 2 months

      // Trigger age of majority
      await expect(
        familyRegistry.checkAndTriggerMajority(child1.address)
      )
        .to.emit(familyRegistry, "AgeOfMajorityReached")
        .withArgs(child1.address, parent.address, await time.latest() + 1);

      // Verify guardianship is terminated
      expect(await familyRegistry.isActiveGuardian(parent.address, child1.address)).to.equal(false);

      // Verify child can now manage their own records
      await fhirRegistry.connect(child1).addRecord(validCID3, dataHash1, 2); // Can add their own records
    });

    it("Should allow record ownership transfer at majority", async function () {
      // Fast forward to majority
      await time.increase(2 * 30 * ONE_DAY);
      await familyRegistry.checkAndTriggerMajority(child1.address);

      // Parent can transfer ownership of child's records back to child
      await expect(
        familyRegistry.connect(parent).transferRecordOwnership(
          child1.address,
          child1.address,
          [validCID1, validCID2],
          "Coming of age - returning ownership"
        )
      )
        .to.emit(familyRegistry, "RecordOwnershipTransferred");

      // Verify records are still accessible to child
      const records = await fhirRegistry.getRecords(child1.address, true);
      expect(records.length).to.equal(2);
    });
  });

  describe("Comprehensive Family Medical History", function () {
    beforeEach(async function () {
      // Setup complete family with medical histories
      const currentTime = await time.latest();

      // Add family relationships
      await familyRegistry.connect(grandparent).addFamilyMember(
        parent.address,
        "child",
        currentTime - (40 * 365 * ONE_DAY),
        "My child",
        true
      );

      // Add medical records across generations
      await fhirRegistry.connect(grandparent).addRecord(validCID1, dataHash3, 1); // Genetic condition
      await fhirRegistry.connect(parent).addRecord(validCID2, dataHash2, 1); // Family history
      
      // Setup inheritance
      await familyRegistry.connect(grandparent).setInheritanceRules(
        [parent.address, child1.address, child2.address],
        "Genetic and family medical history"
      );

      // Trigger inheritance
      await familyRegistry.connect(notary).triggerInheritance(grandparent.address, "Death cert");
      
      // Transfer inherited records
      await familyRegistry.connect(parent).transferRecordOwnership(
        grandparent.address,
        parent.address,
        [validCID1],
        "Inheritance"
      );

      await familyRegistry.connect(child2).transferRecordOwnership(
        grandparent.address,
        child2.address,
        [validCID1],
        "Inheritance"
      );
    });

    it("Should provide comprehensive family medical history", async function () {
      // Child2 should have access to both their own and inherited records
      const [ownRecords, inheritedRecords] = await fhirRegistry.getFamilyMedicalHistory(
        child2.address,
        true
      );

      expect(inheritedRecords.length).to.equal(1);
      expect(inheritedRecords[0].cid).to.equal(validCID1);

      // Verify inheritance tracking
      const inheritedCids = await fhirRegistry.getInheritedRecords(child2.address, grandparent.address);
      expect(inheritedCids.length).to.equal(1);
      expect(inheritedCids[0]).to.equal(validCID1);
    });

    it("Should track record inheritors", async function () {
      const inheritors = await fhirRegistry.getRecordInheritors(validCID1);
      expect(inheritors.length).to.equal(2); // parent and child2
      expect(inheritors).to.include(parent.address);
      expect(inheritors).to.include(child2.address);
    });

    it("Should support genetic counseling scenarios", async function () {
      // Doctor needs access to family history for genetic counseling
      await accessControl.connect(parent).grantAccess(
        specialist.address,
        validCID1, // Inherited genetic record
        SEVEN_DAYS,
        "Genetic counseling session"
      );

      await accessControl.connect(parent).grantAccess(
        specialist.address,
        validCID2, // Parent's own medical history
        SEVEN_DAYS,
        "Family history review"
      );

      // Specialist can access comprehensive family history
      expect(await accessControl.verifyAccess(specialist.address, parent.address, validCID1)).to.equal(true);
      expect(await accessControl.verifyAccess(specialist.address, parent.address, validCID2)).to.equal(true);
    });
  });

  describe("Emergency and Temporary Guardianship", function () {
    it("Should handle temporary guardianship scenarios", async function () {
      // Parent establishes temporary guardianship while traveling
      const tempDuration = 14 * ONE_DAY; // 2 weeks
      
      await familyRegistry.connect(parent).establishGuardianship(
        child1.address,
        GuardianType.Temporary,
        tempDuration,
        "Parents traveling - temporary care",
        3 // Can manage records and grant access
      );

      // Add medical record as temporary guardian
      await fhirRegistry.connect(parent).addRecordAsGuardian(
        child1.address,
        validCID1,
        dataHash1,
        1
      );

      // Temporary guardian can grant emergency access
      await accessControl.connect(parent).grantAccessAsGuardian(
        child1.address,
        doctor.address,
        validCID1,
        ONE_DAY,
        "Emergency medical consultation"
      );

      expect(await accessControl.verifyAccess(doctor.address, child1.address, validCID1)).to.equal(true);

      // Fast forward past temporary guardianship period
      await time.increase(15 * ONE_DAY);

      // Guardianship should expire
      expect(await familyRegistry.isActiveGuardian(parent.address, child1.address)).to.equal(false);
    });

    it("Should handle healthcare power of attorney", async function () {
      // Adult child grants healthcare POA to parent
      await familyRegistry.connect(parent).establishGuardianship(
        child2.address, // Adult child
        GuardianType.PowerOfAttorney,
        0, // Permanent until revoked
        "Healthcare decisions POA",
        6 // Can grant access and inherit, but not manage records directly
      );

      // Parent can grant access to child's records as POA
      await fhirRegistry.connect(child2).addRecord(validCID1, dataHash1, 1);
      
      await accessControl.connect(parent).grantAccessAsGuardian(
        child2.address,
        doctor.address,
        validCID1,
        SEVEN_DAYS,
        "Medical consultation under POA"
      );

      expect(await accessControl.verifyAccessWithGuardian(
        doctor.address,
        child2.address,
        validCID1
      )).to.equal(true);
    });
  });

  describe("Complex Access Scenarios", function () {
    it("Should handle divorced parent scenarios", async function () {
      // Both parents are guardians
      await familyRegistry.connect(parent).establishGuardianship(
        child1.address,
        GuardianType.Parent,
        0,
        "Mother",
        7
      );

      await familyRegistry.connect(child2).establishGuardianship( // Using child2 as second parent
        child1.address,
        GuardianType.Parent,
        0,
        "Father",
        7
      );

      // Child has medical record
      await fhirRegistry.connect(parent).addRecordAsGuardian(child1.address, validCID1, dataHash1, 0);

      // Both parents can grant access independently
      await accessControl.connect(parent).grantAccessAsGuardian(
        child1.address,
        doctor.address,
        validCID1,
        SEVEN_DAYS,
        "Consultation with mother's permission"
      );

      // Second parent can also grant access to different provider
      await accessControl.connect(child2).grantAccessAsGuardian(
        child1.address,
        specialist.address,
        validCID1,
        SEVEN_DAYS,
        "Specialist consultation with father's permission"
      );

      // Both providers should have access
      expect(await accessControl.verifyAccess(doctor.address, child1.address, validCID1)).to.equal(true);
      expect(await accessControl.verifyAccess(specialist.address, child1.address, validCID1)).to.equal(true);
    });

    it("Should handle guardian hierarchy and conflicts", async function () {
      // Legal guardian overrides temporary guardian
      await familyRegistry.connect(parent).establishGuardianship(
        child1.address,
        GuardianType.LegalGuardian,
        0,
        "Court-appointed guardian",
        7
      );

      await familyRegistry.connect(grandparent).establishGuardianship(
        child1.address,
        GuardianType.Temporary,
        7 * ONE_DAY,
        "Temporary care",
        3
      );

      // Both should be active guardians
      expect(await familyRegistry.isActiveGuardian(parent.address, child1.address)).to.equal(true);
      expect(await familyRegistry.isActiveGuardian(grandparent.address, child1.address)).to.equal(true);

      // Legal guardian can revoke temporary guardianship
      const relationships = await familyRegistry.getGuardianRelationships(child1.address);
      const tempIndex = relationships.findIndex(r => r.guardianType === GuardianType.Temporary);

      await familyRegistry.connect(parent).revokeGuardianship(child1.address, tempIndex);

      expect(await familyRegistry.isActiveGuardian(grandparent.address, child1.address)).to.equal(false);
    });
  });
});