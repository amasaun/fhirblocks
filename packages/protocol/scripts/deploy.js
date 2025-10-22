const { ethers, upgrades } = require("hardhat");

async function main() {
  console.log("🚀 Starting FHIRBlocks Protocol Deployment...\n");

  // Get deployer account
  const [deployer] = await ethers.getSigners();
  console.log("📍 Deploying contracts with account:", deployer.address);
  console.log("💰 Account balance:", ethers.utils.formatEther(await deployer.getBalance()), "ETH\n");

  // Deploy FamilyRegistry first (needed by other contracts)
  console.log("1️⃣  Deploying FamilyRegistry...");
  const FamilyRegistry = await ethers.getContractFactory("FamilyRegistry");
  const familyRegistry = await upgrades.deployProxy(
    FamilyRegistry,
    [ethers.constants.AddressZero, ethers.constants.AddressZero], // Temporary addresses
    {
      initializer: "initialize",
      kind: "uups"
    }
  );
  await familyRegistry.deployed();
  console.log("✅ FamilyRegistry deployed to:", familyRegistry.address);
  console.log("   Implementation:", await upgrades.erc1967.getImplementationAddress(familyRegistry.address));

  // Deploy FHIRBlocksRegistry
  console.log("\n2️⃣  Deploying FHIRBlocksRegistry...");
  const FHIRBlocksRegistry = await ethers.getContractFactory("FHIRBlocksRegistry");
  const registry = await upgrades.deployProxy(FHIRBlocksRegistry, [familyRegistry.address], {
    initializer: "initialize",
    kind: "uups"
  });
  await registry.deployed();
  console.log("✅ FHIRBlocksRegistry deployed to:", registry.address);
  console.log("   Implementation:", await upgrades.erc1967.getImplementationAddress(registry.address));

  // Deploy ProviderRegistry
  console.log("\n3️⃣  Deploying ProviderRegistry...");
  const ProviderRegistry = await ethers.getContractFactory("ProviderRegistry");
  const providerRegistry = await upgrades.deployProxy(ProviderRegistry, [], {
    initializer: "initialize",
    kind: "uups"
  });
  await providerRegistry.deployed();
  console.log("✅ ProviderRegistry deployed to:", providerRegistry.address);
  console.log("   Implementation:", await upgrades.erc1967.getImplementationAddress(providerRegistry.address));

  // Deploy AccessControl
  console.log("\n4️⃣  Deploying AccessControl...");
  const AccessControl = await ethers.getContractFactory("AccessControl");
  const accessControl = await upgrades.deployProxy(
    AccessControl,
    [providerRegistry.address, familyRegistry.address],
    {
      initializer: "initialize",
      kind: "uups"
    }
  );
  await accessControl.deployed();
  console.log("✅ AccessControl deployed to:", accessControl.address);
  console.log("   Implementation:", await upgrades.erc1967.getImplementationAddress(accessControl.address));

  // Update cross-contract references
  console.log("\n5️⃣  Updating contract references...");
  
  // Update FamilyRegistry with correct contract addresses
  await familyRegistry.updateContractAddresses(registry.address, accessControl.address);
  console.log("✅ FamilyRegistry contract addresses updated");
  
  // Add deployer as initial authorized notary (can be changed later)
  await familyRegistry.addAuthorizedNotary(deployer.address);
  console.log("✅ Deployer added as authorized notary to FamilyRegistry");

  // Save deployment addresses
  const deployment = {
    network: hre.network.name,
    deployedAt: new Date().toISOString(),
    deployer: deployer.address,
    contracts: {
      FamilyRegistry: {
        proxy: familyRegistry.address,
        implementation: await upgrades.erc1967.getImplementationAddress(familyRegistry.address)
      },
      FHIRBlocksRegistry: {
        proxy: registry.address,
        implementation: await upgrades.erc1967.getImplementationAddress(registry.address)
      },
      ProviderRegistry: {
        proxy: providerRegistry.address,
        implementation: await upgrades.erc1967.getImplementationAddress(providerRegistry.address)
      },
      AccessControl: {
        proxy: accessControl.address,
        implementation: await upgrades.erc1967.getImplementationAddress(accessControl.address)
      }
    }
  };

  // Write deployment info to file
  const fs = require("fs");
  const deploymentPath = `./deployments/${hre.network.name}-${Date.now()}.json`;
  
  // Create deployments directory if it doesn't exist
  if (!fs.existsSync("./deployments")) {
    fs.mkdirSync("./deployments");
  }
  
  fs.writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2));
  console.log(`\n📄 Deployment info saved to: ${deploymentPath}`);

  // Verify contracts on Etherscan (if not on localhost)
  if (hre.network.name !== "localhost" && hre.network.name !== "hardhat") {
    console.log("\n🔍 Waiting for block confirmations before verification...");
    
    // Wait for 5 block confirmations
    await registry.deployTransaction.wait(5);
    await providerRegistry.deployTransaction.wait(5);
    await accessControl.deployTransaction.wait(5);
    
    console.log("🔍 Verifying contracts on Etherscan...");
    
    try {
      // Verify FHIRBlocksRegistry implementation
      await hre.run("verify:verify", {
        address: await upgrades.erc1967.getImplementationAddress(registry.address),
        constructorArguments: []
      });
      console.log("✅ FHIRBlocksRegistry implementation verified");
    } catch (error) {
      console.log("⚠️  FHIRBlocksRegistry verification failed:", error.message);
    }

    try {
      // Verify ProviderRegistry implementation
      await hre.run("verify:verify", {
        address: await upgrades.erc1967.getImplementationAddress(providerRegistry.address),
        constructorArguments: []
      });
      console.log("✅ ProviderRegistry implementation verified");
    } catch (error) {
      console.log("⚠️  ProviderRegistry verification failed:", error.message);
    }

    try {
      // Verify AccessControl implementation
      await hre.run("verify:verify", {
        address: await upgrades.erc1967.getImplementationAddress(accessControl.address),
        constructorArguments: []
      });
      console.log("✅ AccessControl implementation verified");
    } catch (error) {
      console.log("⚠️  AccessControl verification failed:", error.message);
    }
  }

  console.log("\n🎉 FHIRBlocks Protocol deployment complete!");
  console.log("\n📋 Summary:");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("FamilyRegistry:    ", familyRegistry.address);
  console.log("FHIRBlocksRegistry:", registry.address);
  console.log("ProviderRegistry:  ", providerRegistry.address);
  console.log("AccessControl:     ", accessControl.address);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("\n👨‍👩‍👧‍👦 Family & Generational Features:");
  console.log("• Guardian management for minors");
  console.log("• Automatic ownership transfer at age of majority");
  console.log("• Multi-generational record inheritance");
  console.log("• Family medical history aggregation");
  console.log("• Emergency and temporary guardianship support");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Deployment failed:", error);
    process.exit(1);
  });