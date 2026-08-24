const hre = require("hardhat");

async function main() {
  console.log("🚀 Starting ByeBut Carbon NFT & Marketplace deployment...");

  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  // 1. Deploy CarbonNFT
  const CarbonNFT = await hre.ethers.getContractFactory("CarbonNFT");
  const carbonNFT = await CarbonNFT.deploy();
  await carbonNFT.waitForDeployment();
  const nftAddress = await carbonNFT.getAddress();
  console.log("✅ CarbonNFT deployed to:", nftAddress);

  // 2. Deploy CarbonMarketplace
  const CarbonMarketplace = await hre.ethers.getContractFactory("CarbonMarketplace");
  const marketplace = await CarbonMarketplace.deploy(nftAddress, deployer.address);
  await marketplace.waitForDeployment();
  const marketplaceAddress = await marketplace.getAddress();
  console.log("✅ CarbonMarketplace deployed to:", marketplaceAddress);

  console.log("\n Deployment Summary:");
  console.log("-----------------------");
  console.log("CarbonNFT:", nftAddress);
  console.log("CarbonMarketplace:", marketplaceAddress);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
