const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("FamilyRegistry", function () {
  let familyRegistry;
  let fhirRegistry;
  let accessControl;
  let owner;
  let notary;
  let parent;
  let child;
  let guardian;
  let doctor;
  let sibling;

  // Test data
  const EIGHTEEN_YEARS = 18 * 365 * 24 * 60 * 60; // 18 years in seconds
  const ONE_DAY = 24 * 60 * 60;
  const validCID = "QmYwAPJzv5CZsnAzt8auVZRAdpYtYfxkMpPA8HqDdBGTqE";

  // Guardian types
  const GuardianType = {
    Parent: 0,
    LegalGuardian: 1,
    PowerOfAttorney: 2,
    Healthcare: 3,
    Temporary: 4,
    Emergency: 5
  };

  beforeEach(async function () {
    [owner, notary, parent, child, guardian, doctor, sibling] = await ethers.getSigners();

    // Deploy FHIRBlocksRegistry first (needed for FamilyRegistry)
    const FHIRBlocksRegistry = await ethers.getContractFactory("FHIRBlocksRegistry");
    fhirRegistry = await upgrades.deployProxy(FHIRBlocksRegistry, [ethers.constants.AddressZero], {
      initializer: "initialize"
    });
    await fhirRegistry.deployed();

    // Deploy AccessControl
    const AccessControl = await ethers.getContractFactory("AccessControl");
    accessControl = await upgrades.deployProxy(AccessControl, [
      ethers.constants.AddressZero, // provider registry
      ethers.constants.AddressZero  // family registry (will update later)
    ], {
      initializer: "initialize"
    });
    await accessControl.deployed();

    // Deploy FamilyRegistry
    const FamilyRegistry = await ethers.getContractFactory("FamilyRegistry");
    familyRegistry = await upgrades.deployProxy(FamilyRegistry, [
      fhirRegistry.address,
      accessControl.address
    ], {
      initializer: "initialize"
    });
    await familyRegistry.deployed();

    // Update contract addresses
    await fhirRegistry.updateFamilyRegistry(familyRegistry.address);
    await accessControl.updateContractAddresses(
      ethers.constants.AddressZero,
      familyRegistry.address
    );

    // Add authorized notary
    await familyRegistry.addAuthorizedNotary(notary.address);
  });

  describe("Deployment", function () {
    it("Should set the right owner and contract addresses", async function () {
      expect(await familyRegistry.owner()).to.equal(owner.address);
      expect(await familyRegistry.fhirRegistryContract()).to.equal(fhirRegistry.address);
      expect(await familyRegistry.accessControlContract()).to.equal(accessControl.address);
    });

    it("Should set correct age of majority", async function () {
      expect(await familyRegistry.ageOfMajority()).to.equal(EIGHTEEN_YEARS);
    });
  });

  describe("Guardian Relationships", function () {
    it("Should establish parent-child guardianship", async function () {
      const permissions = 7; // canManageRecords | canGrantAccess | canInheritRecords

      await expect(
        familyRegistry.connect(parent).establishGuardianship(
          child.address,
          GuardianType.Parent,
          0, // Permanent
          "Parent-child relationship",
          permissions
        )
      )
        .to.emit(familyRegistry, "GuardianshipEstablished")
        .withArgs(parent.address, child.address, GuardianType.Parent, await time.latest() + 1);

      expect(await familyRegistry.isActiveGuardian(parent.address, child.address)).to.equal(true);
    });

    it("Should establish temporary guardianship", async function () {
      const duration = 7 * ONE_DAY; // 7 days
      const permissions = 3; // canManageRecords | canGrantAccess

      await familyRegistry.connect(guardian).establishGuardianship(
        child.address,
        GuardianType.Temporary,
        duration,
        "Temporary care",
        permissions
      );

      expect(await familyRegistry.isActiveGuardian(guardian.address, child.address)).to.equal(true);
    });

    it("Should prevent self-guardianship", async function () {
      await expect(
        familyRegistry.connect(parent).establishGuardianship(
          parent.address,
          GuardianType.Parent,
          0,
          "Self",
          7
        )
      ).to.be.revertedWith("Cannot be guardian of self");
    });

    it("Should get guardian relationships", async function () {
      await familyRegistry.connect(parent).establishGuardianship(
        child.address,
        GuardianType.Parent,
        0,
        "Parent-child",
        7
      );

      const relationships = await familyRegistry.getGuardianRelationships(child.address);
      expect(relationships.length).to.equal(1);
      expect(relationships[0].guardian).to.equal(parent.address);
      expect(relationships[0].ward).to.equal(child.address);
      expect(relationships[0].guardianType).to.equal(GuardianType.Parent);
    });

    it("Should get wards for guardian", async function () {
      await familyRegistry.connect(parent).establishGuardianship(
        child.address,
        GuardianType.Parent,
        0,
        "Parent-child",
        7
      );

      const wards = await familyRegistry.getWards(parent.address);
      expect(wards.length).to.equal(1);
      expect(wards[0]).to.equal(child.address);
    });
  });

  describe("Family Management", function () {
    it("Should add family members", async function () {
      const birthDate = (await time.latest()) - (10 * 365 * ONE_DAY); // 10 years old

      await expect(
        familyRegistry.connect(parent).addFamilyMember(
          child.address,
          "child",
          birthDate,
          "My child",
          true // Can inherit
        )
      )
        .to.emit(familyRegistry, "FamilyMemberAdded")
        .withArgs(parent.address, child.address, "child", await time.latest() + 1);

      const familyMembers = await familyRegistry.getFamilyMembers(parent.address);
      expect(familyMembers.length).to.equal(1);
      expect(familyMembers[0].memberAddress).to.equal(child.address);
      expect(familyMembers[0].relationship).to.equal("child");
      expect(familyMembers[0].canInheritRecords).to.equal(true);
    });

    it("Should prevent adding family member with future birth date", async function () {
      const futureBirthDate = (await time.latest()) + ONE_DAY;

      await expect(
        familyRegistry.connect(parent).addFamilyMember(
          child.address,
          "child",
          futureBirthDate,
          "Future child",
          true
        )
      ).to.be.revertedWith("Birth date cannot be in future");
    });

    it("Should add multiple family members", async function () {
      const birthDate1 = (await time.latest()) - (15 * 365 * ONE_DAY);
      const birthDate2 = (await time.latest()) - (12 * 365 * ONE_DAY);

      await familyRegistry.connect(parent).addFamilyMember(
        child.address,
        "child",
        birthDate1,
        "Oldest child",
        true
      );

      await familyRegistry.connect(parent).addFamilyMember(
        sibling.address,
        "child",
        birthDate2,
        "Younger child",
        true
      );

      const familyMembers = await familyRegistry.getFamilyMembers(parent.address);
      expect(familyMembers.length).to.equal(2);
    });
  });

  describe("Age of Majority", function () {
    beforeEach(async function () {
      const birthDate = (await time.latest()) - (17 * 365 * ONE_DAY + 11 * 30 * ONE_DAY); // 17 years 11 months old
      
      await familyRegistry.connect(parent).addFamilyMember(
        child.address,
        "child",
        birthDate,
        "My child",
        true
      );
      
      await familyRegistry.connect(parent).establishGuardianship(
        child.address,
        GuardianType.Parent,
        0,
        "Parent-child",
        7
      );
    });

    it("Should not allow majority check before 18", async function () {
      await expect(
        familyRegistry.checkAndTriggerMajority(child.address)
      ).to.be.revertedWith("Has not reached majority age");
    });

    it("Should trigger age of majority transition", async function () {
      // Fast forward to 18th birthday + 1 day
      await time.increase(2 * 30 * ONE_DAY); // 2 months forward

      await expect(
        familyRegistry.checkAndTriggerMajority(child.address)
      )
        .to.emit(familyRegistry, "AgeOfMajorityReached")
        .withArgs(child.address, parent.address, await time.latest() + 1);

      expect(await familyRegistry.hasReachedMajority(child.address)).to.equal(true);
      expect(await familyRegistry.isActiveGuardian(parent.address, child.address)).to.equal(false);
    });

    it("Should not allow duplicate majority triggers", async function () {
      await time.increase(2 * 30 * ONE_DAY);
      
      await familyRegistry.checkAndTriggerMajority(child.address);
      
      await expect(
        familyRegistry.checkAndTriggerMajority(child.address)
      ).to.be.revertedWith("Already reached majority");
    });
  });

  describe("Inheritance Rules", function () {
    it("Should set inheritance rules", async function () {
      const inheritors = [child.address, sibling.address];
      const conditions = "Upon death or incapacitation";

      await familyRegistry.connect(parent).setInheritanceRules(inheritors, conditions);

      const [inheritorsResult, isActive, triggeredAt, conditionsResult] = 
        await familyRegistry.getInheritanceRule(parent.address);

      expect(inheritorsResult.length).to.equal(2);
      expect(inheritorsResult[0]).to.equal(child.address);
      expect(inheritorsResult[1]).to.equal(sibling.address);
      expect(isActive).to.equal(true);
      expect(triggeredAt).to.equal(0);
      expect(conditionsResult).to.equal(conditions);
    });

    it("Should require at least one inheritor", async function () {
      await expect(
        familyRegistry.connect(parent).setInheritanceRules([], "No conditions")
      ).to.be.revertedWith("Must have at least one inheritor");
    });

    it("Should trigger inheritance", async function () {
      const inheritors = [child.address, sibling.address];
      await familyRegistry.connect(parent).setInheritanceRules(inheritors, "Upon death");

      await expect(
        familyRegistry.connect(notary).triggerInheritance(
          parent.address,
          "Death Certificate #123"
        )
      )
        .to.emit(familyRegistry, "RecordInheritanceTriggered")
        .withArgs(parent.address, inheritors, await time.latest() + 1);

      const [, , triggeredAt,] = await familyRegistry.getInheritanceRule(parent.address);
      expect(triggeredAt).to.be.gt(0);
    });

    it("Should only allow authorized notary to trigger inheritance", async function () {
      const inheritors = [child.address];
      await familyRegistry.connect(parent).setInheritanceRules(inheritors, "Upon death");

      await expect(
        familyRegistry.connect(child).triggerInheritance(
          parent.address,
          "Fake certificate"
        )
      ).to.be.revertedWith("Not authorized notary");
    });
  });

  describe("Guardianship Revocation", function () {
    beforeEach(async function () {
      await familyRegistry.connect(parent).establishGuardianship(
        child.address,
        GuardianType.Parent,
        0,
        "Parent-child",
        7
      );
    });

    it("Should allow guardian to revoke their own guardianship", async function () {
      await expect(
        familyRegistry.connect(parent).revokeGuardianship(child.address, 0)
      )
        .to.emit(familyRegistry, "GuardianshipRevoked")
        .withArgs(parent.address, child.address, parent.address, await time.latest() + 1);

      expect(await familyRegistry.isActiveGuardian(parent.address, child.address)).to.equal(false);
    });

    it("Should allow ward to revoke guardianship", async function () {
      await expect(
        familyRegistry.connect(child).revokeGuardianship(child.address, 0)
      )
        .to.emit(familyRegistry, "GuardianshipRevoked")
        .withArgs(parent.address, child.address, child.address, await time.latest() + 1);

      expect(await familyRegistry.isActiveGuardian(parent.address, child.address)).to.equal(false);
    });

    it("Should allow owner to revoke guardianship", async function () {
      await expect(
        familyRegistry.connect(owner).revokeGuardianship(child.address, 0)
      )
        .to.emit(familyRegistry, "GuardianshipRevoked")
        .withArgs(parent.address, child.address, owner.address, await time.latest() + 1);
    });

    it("Should not allow unauthorized revocation", async function () {
      await expect(
        familyRegistry.connect(guardian).revokeGuardianship(child.address, 0)
      ).to.be.revertedWith("Not authorized to revoke");
    });

    it("Should not allow revoking inactive guardianship", async function () {
      await familyRegistry.connect(parent).revokeGuardianship(child.address, 0);
      
      await expect(
        familyRegistry.connect(parent).revokeGuardianship(child.address, 0)
      ).to.be.revertedWith("Guardianship already inactive");
    });
  });

  describe("Record Transfer", function () {
    beforeEach(async function () {
      await familyRegistry.connect(parent).establishGuardianship(
        child.address,
        GuardianType.Parent,
        0,
        "Parent-child",
        7
      );
    });

    it("Should allow self-transfer", async function () {
      await expect(
        familyRegistry.connect(parent).transferRecordOwnership(
          parent.address,
          child.address,
          [validCID],
          "Coming of age"
        )
      )
        .to.emit(familyRegistry, "RecordOwnershipTransferred")
        .withArgs(parent.address, child.address, [validCID], "Coming of age", await time.latest() + 1);
    });

    it("Should allow guardian transfer", async function () {
      await expect(
        familyRegistry.connect(parent).transferRecordOwnership(
          child.address,
          parent.address,
          [validCID],
          "Temporary custody"
        )
      )
        .to.emit(familyRegistry, "RecordOwnershipTransferred");
    });

    it("Should allow inheritance transfer", async function () {
      const inheritors = [child.address];
      await familyRegistry.connect(parent).setInheritanceRules(inheritors, "Upon death");
      await familyRegistry.connect(notary).triggerInheritance(parent.address, "Death cert");

      await expect(
        familyRegistry.connect(child).transferRecordOwnership(
          parent.address,
          child.address,
          [validCID],
          "Inheritance"
        )
      )
        .to.emit(familyRegistry, "RecordOwnershipTransferred");

      expect(await familyRegistry.hasInheritedFrom(parent.address, child.address)).to.equal(true);
    });

    it("Should reject unauthorized transfer", async function () {
      await expect(
        familyRegistry.connect(sibling).transferRecordOwnership(
          parent.address,
          child.address,
          [validCID],
          "Unauthorized"
        )
      ).to.be.revertedWith("Not authorized for transfer");
    });
  });

  describe("Administrative Functions", function () {
    it("Should add authorized notary", async function () {
      const newNotary = doctor;
      
      await familyRegistry.addAuthorizedNotary(newNotary.address);
      
      // Test that new notary can trigger inheritance
      const inheritors = [child.address];
      await familyRegistry.connect(parent).setInheritanceRules(inheritors, "Test");
      
      await expect(
        familyRegistry.connect(newNotary).triggerInheritance(parent.address, "Test cert")
      ).to.not.be.reverted;
    });

    it("Should remove authorized notary", async function () {
      await familyRegistry.removeAuthorizedNotary(notary.address);
      
      const inheritors = [child.address];
      await familyRegistry.connect(parent).setInheritanceRules(inheritors, "Test");
      
      await expect(
        familyRegistry.connect(notary).triggerInheritance(parent.address, "Test cert")
      ).to.be.revertedWith("Not authorized notary");
    });

    it("Should update age of majority", async function () {
      const newAge = 21 * 365 * ONE_DAY; // 21 years
      
      await familyRegistry.updateAgeOfMajority(newAge);
      expect(await familyRegistry.ageOfMajority()).to.equal(newAge);
    });

    it("Should update contract addresses", async function () {
      const newFhirRegistry = doctor.address; // Mock address
      const newAccessControl = sibling.address; // Mock address
      
      await familyRegistry.updateContractAddresses(newFhirRegistry, newAccessControl);
      
      expect(await familyRegistry.fhirRegistryContract()).to.equal(newFhirRegistry);
      expect(await familyRegistry.accessControlContract()).to.equal(newAccessControl);
    });

    it("Should only allow owner to perform admin functions", async function () {
      await expect(
        familyRegistry.connect(parent).addAuthorizedNotary(doctor.address)
      ).to.be.revertedWith("Ownable: caller is not the owner");

      await expect(
        familyRegistry.connect(parent).updateAgeOfMajority(21 * 365 * ONE_DAY)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });
  });

  describe("Access Control", function () {
    it("Should pause and unpause contract", async function () {
      await familyRegistry.pause();
      expect(await familyRegistry.paused()).to.equal(true);
      
      await expect(
        familyRegistry.connect(parent).establishGuardianship(
          child.address,
          GuardianType.Parent,
          0,
          "Test",
          7
        )
      ).to.be.revertedWith("Pausable: paused");
      
      await familyRegistry.unpause();
      expect(await familyRegistry.paused()).to.equal(false);
      
      await expect(
        familyRegistry.connect(parent).establishGuardianship(
          child.address,
          GuardianType.Parent,
          0,
          "Test",
          7
        )
      ).to.not.be.reverted;
    });
  });

  describe("Integration with Other Contracts", function () {
    it("Should integrate with FHIRBlocksRegistry for guardian record management", async function () {
      // Setup guardian relationship
      await familyRegistry.connect(parent).establishGuardianship(
        child.address,
        GuardianType.Parent,
        0,
        "Parent-child",
        7
      );

      const dataHash = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("test data"));

      // Guardian should be able to add records for ward
      await expect(
        fhirRegistry.connect(parent).addRecordAsGuardian(
          child.address,
          validCID,
          dataHash,
          0 // Lab record
        )
      )
        .to.emit(fhirRegistry, "GuardianRecordAdded")
        .withArgs(parent.address, child.address, validCID, await time.latest() + 1);

      // Verify record was added to ward's records
      const records = await fhirRegistry.getRecords(child.address, true);
      expect(records.length).to.equal(1);
      expect(records[0].cid).to.equal(validCID);
    });
  });
});