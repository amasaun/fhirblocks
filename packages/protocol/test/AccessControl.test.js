const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("AccessControl", function () {
  let accessControl;
  let providerRegistry;
  let owner;
  let patient1;
  let patient2;
  let provider1;
  let provider2;
  let provider3;

  // Test data
  const validCID = "QmYwAPJzv5CZsnAzt8auVZRAdpYtYfxkMpPA8HqDdBGTqE";
  const validCID2 = "QmYwAPJzv5CZsnAzt8auVZRAdpYtYfxkMpPA8HqDdBGTqF";
  const validCID3 = "QmYwAPJzv5CZsnAzt8auVZRAdpYtYfxkMpPA8HqDdBGTqG";
  const reason = "Medical consultation";
  const delegationReason = "Specialist referral";

  // Time constants
  const ONE_DAY = 24 * 60 * 60;
  const SEVEN_DAYS = 7 * ONE_DAY;
  const THIRTY_DAYS = 30 * ONE_DAY;
  const ONE_YEAR = 365 * ONE_DAY;

  beforeEach(async function () {
    [owner, patient1, patient2, provider1, provider2, provider3] = await ethers.getSigners();

    // Deploy mock provider registry
    const ProviderRegistry = await ethers.getContractFactory("ProviderRegistry");
    providerRegistry = await upgrades.deployProxy(ProviderRegistry, [], {
      initializer: "initialize"
    });
    await providerRegistry.deployed();

    // Deploy AccessControl
    const AccessControl = await ethers.getContractFactory("AccessControl");
    accessControl = await upgrades.deployProxy(
      AccessControl,
      [providerRegistry.address],
      { initializer: "initialize" }
    );
    await accessControl.deployed();
  });

  describe("Deployment", function () {
    it("Should set the right owner and provider registry", async function () {
      expect(await accessControl.owner()).to.equal(owner.address);
      expect(await accessControl.providerRegistry()).to.equal(providerRegistry.address);
    });

    it("Should be unpaused initially", async function () {
      expect(await accessControl.paused()).to.equal(false);
    });

    it("Should have correct configuration constants", async function () {
      expect(await accessControl.MAX_GRANT_DURATION()).to.equal(ONE_YEAR);
      expect(await accessControl.MIN_GRANT_DURATION()).to.equal(3600); // 1 hour
    });
  });

  describe("Granting Access", function () {
    describe("Time-based Access", function () {
      it("Should grant time-based access successfully", async function () {
        const tx = await accessControl.connect(patient1).grantAccess(
          provider1.address,
          validCID,
          SEVEN_DAYS,
          reason
        );

        const receipt = await tx.wait();
        const event = receipt.events?.find(e => e.event === "AccessGranted");
        const grantId = event.args.grantId;

        expect(event.args.grantor).to.equal(patient1.address);
        expect(event.args.grantee).to.equal(provider1.address);
        expect(event.args.cid).to.equal(validCID);
        expect(event.args.isIndefinite).to.equal(false);

        // Verify access
        expect(await accessControl.verifyAccess(
          provider1.address,
          patient1.address,
          validCID
        )).to.equal(true);
      });

      it("Should reject self-grant", async function () {
        await expect(
          accessControl.connect(patient1).grantAccess(
            patient1.address,
            validCID,
            SEVEN_DAYS,
            reason
          )
        ).to.be.revertedWith("Cannot grant to self");
      });

      it("Should reject invalid grantee", async function () {
        await expect(
          accessControl.connect(patient1).grantAccess(
            ethers.constants.AddressZero,
            validCID,
            SEVEN_DAYS,
            reason
          )
        ).to.be.revertedWith("Invalid grantee");
      });

      it("Should reject invalid CID", async function () {
        await expect(
          accessControl.connect(patient1).grantAccess(
            provider1.address,
            "invalidCID",
            SEVEN_DAYS,
            reason
          )
        ).to.be.revertedWith("Invalid CID");
      });

      it("Should reject duration too short", async function () {
        await expect(
          accessControl.connect(patient1).grantAccess(
            provider1.address,
            validCID,
            1800, // 30 minutes
            reason
          )
        ).to.be.revertedWith("Invalid duration");
      });

      it("Should reject duration too long", async function () {
        await expect(
          accessControl.connect(patient1).grantAccess(
            provider1.address,
            validCID,
            ONE_YEAR + 1,
            reason
          )
        ).to.be.revertedWith("Invalid duration");
      });
    });

    describe("Indefinite Access", function () {
      it("Should grant indefinite access successfully", async function () {
        const tx = await accessControl.connect(patient1).grantAccessIndefinite(
          provider1.address,
          validCID,
          reason
        );

        const receipt = await tx.wait();
        const event = receipt.events?.find(e => e.event === "AccessGranted");

        expect(event.args.expiresAt).to.equal(0);
        expect(event.args.isIndefinite).to.equal(true);

        // Verify access
        expect(await accessControl.verifyAccess(
          provider1.address,
          patient1.address,
          validCID
        )).to.equal(true);
      });

      it("Should maintain indefinite access after time passes", async function () {
        await accessControl.connect(patient1).grantAccessIndefinite(
          provider1.address,
          validCID,
          reason
        );

        // Fast forward 2 years
        await time.increase(ONE_YEAR * 2);

        // Access should still be valid
        expect(await accessControl.verifyAccess(
          provider1.address,
          patient1.address,
          validCID
        )).to.equal(true);
      });
    });

    describe("Batch Access", function () {
      it("Should grant batch access successfully", async function () {
        const grantees = [provider1.address, provider2.address, provider3.address];
        const cids = [validCID, validCID2, validCID3];
        const durations = [SEVEN_DAYS, THIRTY_DAYS, 0]; // Last one is indefinite
        const reasons = [reason, reason, reason];

        const grantIds = await accessControl.connect(patient1).callStatic.batchGrantAccess(
          grantees,
          cids,
          durations,
          reasons
        );

        await accessControl.connect(patient1).batchGrantAccess(
          grantees,
          cids,
          durations,
          reasons
        );

        expect(grantIds.length).to.equal(3);

        // Verify all accesses
        expect(await accessControl.verifyAccess(provider1.address, patient1.address, validCID)).to.equal(true);
        expect(await accessControl.verifyAccess(provider2.address, patient1.address, validCID2)).to.equal(true);
        expect(await accessControl.verifyAccess(provider3.address, patient1.address, validCID3)).to.equal(true);
      });

      it("Should reject batch with mismatched arrays", async function () {
        const grantees = [provider1.address, provider2.address];
        const cids = [validCID];
        const durations = [SEVEN_DAYS, THIRTY_DAYS];
        const reasons = [reason, reason];

        await expect(
          accessControl.connect(patient1).batchGrantAccess(grantees, cids, durations, reasons)
        ).to.be.revertedWith("Array length mismatch");
      });

      it("Should reject batch too large", async function () {
        const grantees = new Array(11).fill(provider1.address);
        const cids = new Array(11).fill(validCID);
        const durations = new Array(11).fill(SEVEN_DAYS);
        const reasons = new Array(11).fill(reason);

        await expect(
          accessControl.connect(patient1).batchGrantAccess(grantees, cids, durations, reasons)
        ).to.be.revertedWith("Batch too large");
      });
    });
  });

  describe("Revoking Access", function () {
    let grantId;

    beforeEach(async function () {
      const tx = await accessControl.connect(patient1).grantAccess(
        provider1.address,
        validCID,
        SEVEN_DAYS,
        reason
      );
      const receipt = await tx.wait();
      const event = receipt.events?.find(e => e.event === "AccessGranted");
      grantId = event.args.grantId;
    });

    it("Should allow patient to revoke access", async function () {
      await expect(
        accessControl.connect(patient1).revokeAccess(grantId, "No longer needed")
      )
        .to.emit(accessControl, "AccessRevoked")
        .withArgs(grantId, patient1.address, provider1.address, "No longer needed");

      // Verify access is revoked
      expect(await accessControl.verifyAccess(
        provider1.address,
        patient1.address,
        validCID
      )).to.equal(false);
    });

    it("Should allow grantee to revoke their own access", async function () {
      await expect(
        accessControl.connect(provider1).revokeAccess(grantId, "Self revoke")
      )
        .to.emit(accessControl, "AccessRevoked")
        .withArgs(grantId, provider1.address, provider1.address, "Self revoke");

      expect(await accessControl.verifyAccess(
        provider1.address,
        patient1.address,
        validCID
      )).to.equal(false);
    });

    it("Should reject revocation from unauthorized party", async function () {
      await expect(
        accessControl.connect(provider2).revokeAccess(grantId, "Unauthorized")
      ).to.be.revertedWith("Not authorized");
    });

    it("Should reject revoking already revoked grant", async function () {
      await accessControl.connect(patient1).revokeAccess(grantId, "First revoke");
      
      await expect(
        accessControl.connect(patient1).revokeAccess(grantId, "Second revoke")
      ).to.be.revertedWith("Grant not active");
    });
  });

  describe("Access Delegation", function () {
    beforeEach(async function () {
      // Grant initial access to provider1
      await accessControl.connect(patient1).grantAccess(
        provider1.address,
        validCID,
        THIRTY_DAYS,
        reason
      );
    });

    it("Should allow provider to delegate access", async function () {
      const tx = await accessControl.connect(provider1).delegateAccess(
        provider2.address,
        patient1.address,
        validCID,
        SEVEN_DAYS,
        delegationReason
      );

      const receipt = await tx.wait();
      const delegationEvent = receipt.events?.find(e => e.event === "AccessDelegated");
      const notificationEvent = receipt.events?.find(e => e.event === "PatientNotified");

      expect(delegationEvent.args.fromProvider).to.equal(provider1.address);
      expect(delegationEvent.args.toProvider).to.equal(provider2.address);
      expect(delegationEvent.args.patient).to.equal(patient1.address);
      expect(delegationEvent.args.cid).to.equal(validCID);

      expect(notificationEvent.args.patient).to.equal(patient1.address);
      expect(notificationEvent.args.provider).to.equal(provider1.address);
      expect(notificationEvent.args.action).to.equal("delegation");

      // Verify delegated provider has access
      expect(await accessControl.verifyAccess(
        provider2.address,
        patient1.address,
        validCID
      )).to.equal(true);
    });

    it("Should reject delegation without active access", async function () {
      await expect(
        accessControl.connect(provider2).delegateAccess(
          provider3.address,
          patient1.address,
          validCID,
          SEVEN_DAYS,
          delegationReason
        )
      ).to.be.revertedWith("No active access to delegate");
    });

    it("Should reject self-delegation", async function () {
      await expect(
        accessControl.connect(provider1).delegateAccess(
          provider1.address,
          patient1.address,
          validCID,
          SEVEN_DAYS,
          delegationReason
        )
      ).to.be.revertedWith("Cannot delegate to self");
    });

    it("Should allow patient to revoke delegation", async function () {
      const tx = await accessControl.connect(provider1).delegateAccess(
        provider2.address,
        patient1.address,
        validCID,
        SEVEN_DAYS,
        delegationReason
      );

      const receipt = await tx.wait();
      const event = receipt.events?.find(e => e.event === "AccessDelegated");
      const delegationId = event.args.delegationId;

      await expect(
        accessControl.connect(patient1).revokeDelegation(delegationId)
      )
        .to.emit(accessControl, "DelegationRevoked")
        .withArgs(delegationId, patient1.address);

      // Verify delegated access is revoked
      expect(await accessControl.verifyAccess(
        provider2.address,
        patient1.address,
        validCID
      )).to.equal(false);
    });
  });

  describe("Access Verification", function () {
    it("Should verify active access correctly", async function () {
      await accessControl.connect(patient1).grantAccess(
        provider1.address,
        validCID,
        SEVEN_DAYS,
        reason
      );

      expect(await accessControl.verifyAccess(
        provider1.address,
        patient1.address,
        validCID
      )).to.equal(true);

      expect(await accessControl.verifyAccess(
        provider2.address,
        patient1.address,
        validCID
      )).to.equal(false);
    });

    it("Should reject expired access", async function () {
      await accessControl.connect(patient1).grantAccess(
        provider1.address,
        validCID,
        3600, // 1 hour
        reason
      );

      expect(await accessControl.verifyAccess(
        provider1.address,
        patient1.address,
        validCID
      )).to.equal(true);

      // Fast forward 2 hours
      await time.increase(7200);

      expect(await accessControl.verifyAccess(
        provider1.address,
        patient1.address,
        validCID
      )).to.equal(false);
    });

    it("Should handle multiple grants correctly", async function () {
      // Grant access to multiple providers for different CIDs
      await accessControl.connect(patient1).grantAccess(
        provider1.address,
        validCID,
        SEVEN_DAYS,
        reason
      );

      await accessControl.connect(patient1).grantAccess(
        provider1.address,
        validCID2,
        THIRTY_DAYS,
        reason
      );

      await accessControl.connect(patient1).grantAccess(
        provider2.address,
        validCID,
        SEVEN_DAYS,
        reason
      );

      // Verify all accesses
      expect(await accessControl.verifyAccess(provider1.address, patient1.address, validCID)).to.equal(true);
      expect(await accessControl.verifyAccess(provider1.address, patient1.address, validCID2)).to.equal(true);
      expect(await accessControl.verifyAccess(provider2.address, patient1.address, validCID)).to.equal(true);
      expect(await accessControl.verifyAccess(provider2.address, patient1.address, validCID2)).to.equal(false);
    });
  });

  describe("Getting Grants", function () {
    beforeEach(async function () {
      // Setup multiple grants
      await accessControl.connect(patient1).grantAccess(
        provider1.address,
        validCID,
        SEVEN_DAYS,
        reason
      );
      
      await accessControl.connect(patient1).grantAccess(
        provider2.address,
        validCID2,
        THIRTY_DAYS,
        reason
      );

      await accessControl.connect(patient1).grantAccessIndefinite(
        provider3.address,
        validCID3,
        reason
      );
    });

    it("Should get active grants for patient", async function () {
      const [grantIds, grants] = await accessControl.getActiveGrants(patient1.address);
      
      expect(grantIds.length).to.equal(3);
      expect(grants.length).to.equal(3);
      
      expect(grants[0].grantee).to.equal(provider1.address);
      expect(grants[1].grantee).to.equal(provider2.address);
      expect(grants[2].grantee).to.equal(provider3.address);
    });

    it("Should get grants for provider", async function () {
      const [grantIds, grants] = await accessControl.getProviderGrants(provider1.address);
      
      expect(grantIds.length).to.equal(1);
      expect(grants[0].grantor).to.equal(patient1.address);
      expect(grants[0].cid).to.equal(validCID);
    });

    it("Should exclude expired grants", async function () {
      // Fast forward 8 days (first grant expires)
      await time.increase(8 * ONE_DAY);
      
      const [grantIds, grants] = await accessControl.getProviderGrants(provider1.address);
      expect(grantIds.length).to.equal(0);
      
      const [grantIds2, grants2] = await accessControl.getProviderGrants(provider2.address);
      expect(grantIds2.length).to.equal(1); // Still active
    });
  });

  describe("Provider Registry Integration", function () {
    it("Should update provider registry address", async function () {
      const newRegistry = provider3.address; // Mock address
      
      await accessControl.updateProviderRegistry(newRegistry);
      expect(await accessControl.providerRegistry()).to.equal(newRegistry);
    });

    it("Should reject zero address for provider registry", async function () {
      await expect(
        accessControl.updateProviderRegistry(ethers.constants.AddressZero)
      ).to.be.revertedWith("Invalid registry");
    });

    it("Should only allow owner to update provider registry", async function () {
      await expect(
        accessControl.connect(patient1).updateProviderRegistry(provider3.address)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });
  });

  describe("Access Control and Pausability", function () {
    it("Should pause and unpause contract", async function () {
      await accessControl.pause();
      expect(await accessControl.paused()).to.equal(true);
      
      await expect(
        accessControl.connect(patient1).grantAccess(
          provider1.address,
          validCID,
          SEVEN_DAYS,
          reason
        )
      ).to.be.revertedWith("Pausable: paused");
      
      await accessControl.unpause();
      expect(await accessControl.paused()).to.equal(false);
      
      await expect(
        accessControl.connect(patient1).grantAccess(
          provider1.address,
          validCID,
          SEVEN_DAYS,
          reason
        )
      ).to.not.be.reverted;
    });

    it("Should only allow owner to pause", async function () {
      await expect(
        accessControl.connect(patient1).pause()
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });
  });
});