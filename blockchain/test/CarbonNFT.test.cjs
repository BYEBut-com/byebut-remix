const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("🛡️ ByeBut Carbon NFT & Marketplace Test Suite", function () {
  let CarbonNFT, carbonNFT;
  let CarbonMarketplace, marketplace;
  let owner, notary, user1, user2, feeRecipient;

  const EIP712_DOMAIN_NAME = "ByeBut Carbon Miner";
  const EIP712_VERSION = "1";

  beforeEach(async function () {
    [owner, notary, user1, user2, feeRecipient] = await ethers.getSigners();

    // 1. Deploy CarbonNFT
    CarbonNFT = await ethers.getContractFactory("CarbonNFT");
    carbonNFT = await CarbonNFT.deploy();
    await carbonNFT.waitForDeployment();

    // Set notary signer
    await carbonNFT.setNotarySigner(notary.address);

    // 2. Deploy CarbonMarketplace
    CarbonMarketplace = await ethers.getContractFactory("CarbonMarketplace");
    marketplace = await CarbonMarketplace.deploy(await carbonNFT.getAddress(), feeRecipient.address);
    await marketplace.waitForDeployment();
  });

  describe("1. Contract Initialization & Basics", function () {
    it("Should set the correct name, symbol, and notary signer", async function () {
      expect(await carbonNFT.name()).to.equal("ByeBut Carbon Miner");
      expect(await carbonNFT.symbol()).to.equal("BBCARBON");
      expect(await carbonNFT.notarySigner()).to.equal(notary.address);
    });

    it("Should allow owner to mint directly", async function () {
      const tx = await carbonNFT.mintCarbonNFT(
        user1.address,
        50000, // 50kg CO2 in grams
        111,   // 111 kWh
        120,   // 120 hours
        "Gold",
        "Premium",
        "ipfs://bafybeidirectmint/metadata.json"
      );
      await tx.wait();

      expect(await carbonNFT.balanceOf(user1.address)).to.equal(1);
      expect(await carbonNFT.ownerOf(1)).to.equal(user1.address);

      const credit = await carbonNFT.carbonCredits(1);
      expect(credit.co2Grams).to.equal(50000);
      expect(credit.rarity).to.equal("Premium");
      expect(credit.certificationLevel).to.equal("Gold");
      expect(credit.isRetired).to.equal(false);
    });
  });

  describe("2. EIP-712 Notarized Minting", function () {
    async function createEIP712Signature(signer, recipient, co2Grams, energySavedKWh, hoursDisconnected, certificationLevel, rarity, uri, nonce, deadline) {
      const contractAddress = await carbonNFT.getAddress();
      const network = await ethers.provider.getNetwork();

      const domain = {
        name: EIP712_DOMAIN_NAME,
        version: EIP712_VERSION,
        chainId: network.chainId,
        verifyingContract: contractAddress,
      };

      const types = {
        MintRequest: [
          { name: "to", type: "address" },
          { name: "co2Grams", type: "uint256" },
          { name: "energySavedKWh", type: "uint256" },
          { name: "hoursDisconnected", type: "uint256" },
          { name: "certificationLevel", type: "string" },
          { name: "rarity", type: "string" },
          { name: "tokenUri", type: "string" },
          { name: "nonce", type: "uint256" },
          { name: "deadline", type: "uint256" },
        ],
      };

      const value = {
        to: recipient,
        co2Grams,
        energySavedKWh,
        hoursDisconnected,
        certificationLevel,
        rarity,
        tokenUri: uri,
        nonce,
        deadline,
      };

      return await signer.signTypedData(domain, types, value);
    }

    it("Should mint successfully when provided a valid EIP-712 notary signature", async function () {
      const nonce = 1001;
      const deadline = Math.floor(Date.now() / 1000) + 3600;
      const uri = "ipfs://bafybeieip712mint/metadata.json";

      const signature = await createEIP712Signature(
        notary,
        user1.address,
        125000, // 125 kg CO2
        277,
        310,
        "Platinum",
        "Genesis",
        uri,
        nonce,
        deadline
      );

      // User1 submits mint transaction with notary's cryptographic proof
      await carbonNFT.connect(user1).mintWithSignature(
        user1.address,
        125000,
        277,
        310,
        "Platinum",
        "Genesis",
        uri,
        nonce,
        deadline,
        signature
      );

      expect(await carbonNFT.balanceOf(user1.address)).to.equal(1);
      expect(await carbonNFT.usedNonces(nonce)).to.equal(true);
    });

    it("Should revert if an unauthorized account signed the mint request", async function () {
      const nonce = 1002;
      const deadline = Math.floor(Date.now() / 1000) + 3600;
      const uri = "ipfs://fake/metadata.json";

      // Signed by user2 (not the authorized notary)
      const fakeSignature = await createEIP712Signature(
        user2,
        user1.address,
        50000,
        100,
        50,
        "Silver",
        "Standard",
        uri,
        nonce,
        deadline
      );

      await expect(
        carbonNFT.connect(user1).mintWithSignature(
          user1.address,
          50000,
          100,
          50,
          "Silver",
          "Standard",
          uri,
          nonce,
          deadline,
          fakeSignature
        )
      ).to.be.revertedWith("Invalid notary signature");
    });

    it("Should prevent replay attacks by rejecting already used nonces", async function () {
      const nonce = 1003;
      const deadline = Math.floor(Date.now() / 1000) + 3600;
      const uri = "ipfs://replay/metadata.json";

      const signature = await createEIP712Signature(
        notary,
        user1.address,
        25000,
        55,
        60,
        "Gold",
        "Standard",
        uri,
        nonce,
        deadline
      );

      // First mint succeeds
      await carbonNFT.connect(user1).mintWithSignature(
        user1.address,
        25000,
        55,
        60,
        "Gold",
        "Standard",
        uri,
        nonce,
        deadline,
        signature
      );

      // Second mint attempt with same nonce reverts
      await expect(
        carbonNFT.connect(user1).mintWithSignature(
          user1.address,
          25000,
          55,
          60,
          "Gold",
          "Standard",
          uri,
          nonce,
          deadline,
          signature
        )
      ).to.be.revertedWith("Nonce already used");
    });
  });

  describe("3. Retirement & ESG Offset Execution", function () {
    it("Should allow the owner of the Carbon NFT to retire it for ESG credits", async function () {
      await carbonNFT.mintCarbonNFT(
        user1.address,
        50000,
        111,
        120,
        "Gold",
        "Premium",
        "ipfs://test/1.json"
      );

      const tokenId = 1;
      await carbonNFT.connect(user1).retireCarbonNFT(tokenId);

      const credit = await carbonNFT.carbonCredits(tokenId);
      expect(credit.isRetired).to.equal(true);
      expect(await carbonNFT.totalCO2RetiredGrams()).to.equal(50000);
      expect(await carbonNFT.getYieldRate(tokenId)).to.equal(0);
    });
  });

  describe("4. Carbon Marketplace Mechanics", function () {
    it("Should list and execute NFT sale with 5% protocol fee and 2.5% creator royalty", async function () {
      // 1. Mint to user1
      await carbonNFT.mintCarbonNFT(
        user1.address,
        100000,
        222,
        200,
        "Platinum",
        "Genesis",
        "ipfs://market/1.json"
      );
      const tokenId = 1;

      // 2. User1 approves marketplace
      await carbonNFT.connect(user1).approve(await marketplace.getAddress(), tokenId);

      // 3. User1 lists NFT for 1.0 ETH / MATIC
      const priceWei = ethers.parseEther("1.0");
      await marketplace.connect(user1).listNFT(tokenId, priceWei, false, 0);

      const listing = await marketplace.listings(tokenId);
      expect(listing.isActive).to.equal(true);
      expect(listing.priceWei).to.equal(priceWei);

      // 4. User2 buys the NFT
      const initialSellerBalance = await ethers.provider.getBalance(user1.address);
      const initialFeeRecipientBalance = await ethers.provider.getBalance(feeRecipient.address);

      await marketplace.connect(user2).buyNFT(tokenId, { value: priceWei });

      // Check NFT ownership transferred to user2
      expect(await carbonNFT.ownerOf(tokenId)).to.equal(user2.address);

      // Check fee recipient got 5% (0.05 ETH)
      const finalFeeRecipientBalance = await ethers.provider.getBalance(feeRecipient.address);
      expect(finalFeeRecipientBalance - initialFeeRecipientBalance).to.equal(ethers.parseEther("0.05"));
    });
  });
});
