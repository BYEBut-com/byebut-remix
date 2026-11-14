const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("💎 ByeButToken ($BYE) & ByeButCarbonNFT — contratos EVM", function () {
  let ByeButToken, byeToken;
  let ByeButCarbonNFT, carbonMiner;
  let owner, treasury, user, attacker;

  const ONE = ethers.parseEther("1");

  beforeEach(async function () {
    [owner, treasury, user, attacker] = await ethers.getSigners();

    ByeButToken = await ethers.getContractFactory("ByeButToken");
    byeToken = await ByeButToken.deploy(treasury.address);
    await byeToken.waitForDeployment();

    ByeButCarbonNFT = await ethers.getContractFactory("ByeButCarbonNFT");
    carbonMiner = await ByeButCarbonNFT.deploy(treasury.address, owner.address);
    await carbonMiner.waitForDeployment();
  });

  describe("ByeButToken — $BYE ERC-20 (Polygon L2)", function () {
    it("Should initialize with correct name, symbol and treasury", async function () {
      expect(await byeToken.name()).to.equal("ByeBut Digital Wellness Token");
      expect(await byeToken.symbol()).to.equal("BYE");
      expect(await byeToken.treasuryAddress()).to.equal(treasury.address);
    });

    it("Should revert deployment with zero treasury", async function () {
      await expect(ByeButToken.deploy(ethers.ZeroAddress)).to.be.revertedWith(
        "Treasury cannot be zero address"
      );
    });

    it("Should mint via PoD and reject replayed proof hashes", async function () {
      const proof = ethers.keccak256(ethers.toUtf8Bytes("pod-session-1"));
      await byeToken.mintFromPoD(user.address, 1000n * ONE, proof, "sess-1", 500);

      expect(await byeToken.balanceOf(user.address)).to.equal(1000n * ONE);
      expect(await byeToken.totalSupply()).to.equal(1000n * ONE);
      expect(await byeToken.dailyMintedToday()).to.equal(1000n * ONE);

      // Replay protection
      await expect(
        byeToken.mintFromPoD(user.address, 100n * ONE, proof, "sess-1", 500)
      ).to.be.revertedWith("PoD proof already used");
    });

    it("Should reject minting from accounts without POD_MINTER_ROLE", async function () {
      const proof = ethers.keccak256(ethers.toUtf8Bytes("pod-session-2"));
      await expect(
        byeToken.connect(attacker).mintFromPoD(attacker.address, ONE, proof, "s", 1)
      ).to.be.reverted;
    });

    it("Should burn 0.5% on transfers between non-treasury accounts", async function () {
      const proof = ethers.keccak256(ethers.toUtf8Bytes("pod-session-3"));
      await byeToken.mintFromPoD(owner.address, 1000n * ONE, proof, "sess-3", 500);

      await byeToken.transfer(user.address, 1000n * ONE);

      // 0.5% burn: receiver gets 995, totalBurned = 5
      expect(await byeToken.balanceOf(user.address)).to.equal(995n * ONE);
      expect(await byeToken.totalBurned()).to.equal(5n * ONE);
      expect(await byeToken.balanceOf(owner.address)).to.equal(0n);
    });

    it("Should not burn on transfers involving the treasury", async function () {
      const proof = ethers.keccak256(ethers.toUtf8Bytes("pod-session-4"));
      await byeToken.mintFromPoD(owner.address, 100n * ONE, proof, "sess-4", 100);

      // owner → treasury: exento de burn
      await byeToken.transfer(treasury.address, 100n * ONE);
      expect(await byeToken.balanceOf(treasury.address)).to.equal(100n * ONE);
      expect(await byeToken.totalBurned()).to.equal(0n);
    });
  });

  describe("ByeButCarbonNFT — Carbon Miner ERC-721", function () {
    it("Should initialize with correct name and symbol", async function () {
      expect(await carbonMiner.name()).to.equal("ByeBut Carbon NFT Miner");
      expect(await carbonMiner.symbol()).to.equal("BYE-CARBON");
    });

    it("Should mint a carbon NFT for a PoD-verified session", async function () {
      const tx = await carbonMiner.mintCarbonNFT(
        user.address, 2500, 180, 4, "Gold", "Premium", "ipfs://carbon/1"
      );
      const receipt = await tx.wait();

      expect(await carbonMiner.ownerOf(1)).to.equal(user.address);
      expect(await carbonMiner.balanceOf(user.address)).to.equal(1n);
      expect(await carbonMiner.totalCO2MintedGrams()).to.equal(2500n);

      const credit = await carbonMiner.carbonCredits(1);
      expect(credit.co2Grams).to.equal(2500n);
      expect(credit.certificationLevel).to.equal("Gold");
      expect(credit.rarity).to.equal("Premium");
      expect(receipt.status).to.equal(1);
    });

    it("Should reject minting from accounts without MINTER_ROLE", async function () {
      await expect(
        carbonMiner.connect(attacker).mintCarbonNFT(
          attacker.address, 100, 10, 1, "Bronze", "Starter", "ipfs://x"
        )
      ).to.be.reverted;
    });
  });
});
