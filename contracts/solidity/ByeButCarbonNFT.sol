// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

/**
 * ╔══════════════════════════════════════════════════════════════════════╗
 * ║          ByeBut Carbon NFT — Polygon L2 (ERC-721 + PoD)            ║
 * ║                                                                    ║
 * ║  Carbon NFT Miner que genera yield pasivo en $BYE basado en el     ║
 * ║  CO₂ evitado verificado por Proof of Disconnect (PoD).             ║
 * ║                                                                    ║
 * ║  Características:                                                  ║
 * ║   • ERC-721 Enumerable + URI Storage                               ║
 * ║   • Minteo con firma EIP-712 (backend-verified PoD)                ║
 * ║   • Yield acumulado on-chain (claimable)                           ║
 * ║   • Retirement de créditos de CO₂ (burn permanente)                ║
 * ║   • Rareza algorítmica: Starter / Standard / Premium / Genesis     ║
 * ╚══════════════════════════════════════════════════════════════════════╝
 */
contract ByeButCarbonNFT is ERC721, ERC721URIStorage, ERC721Enumerable, AccessControl, ReentrancyGuard {
    using ECDSA for bytes32;
    using MessageHashUtils for bytes32;

    // ── Roles ────────────────────────────────────────────────────────────
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    bytes32 public constant POD_VERIFIER_ROLE = keccak256("POD_VERIFIER_ROLE");

    // ── Structs ──────────────────────────────────────────────────────────
    struct CarbonCredit {
        uint256 co2Grams;
        uint256 energySavedWh;
        uint256 hoursDisconnected;
        string certificationLevel;     // Basic, Silver, Gold, Platinum
        string rarity;                  // Starter, Standard, Premium, Genesis
        uint256 issuedAt;
        uint256 expiresAt;              // 0 = no expiry
        bool isRetired;
        uint256 accruedYieldWei;
        uint256 lastYieldClaim;
    }

    // ── State ────────────────────────────────────────────────────────────
    uint256 private _nextTokenId;
    uint256 public totalCO2MintedGrams;
    uint256 public totalCO2RetiredGrams;
    address public treasuryAddress;
    address public signerAddress;

    mapping(uint256 => CarbonCredit) public carbonCredits;
    mapping(bytes32 => bool) public usedNonces;

    // Yield rates per rarity (basis points per day per co2Gram)
    mapping(string => uint256) public yieldRateBps;

    // ── Events ───────────────────────────────────────────────────────────
    event CarbonNFTMinted(
        address indexed to,
        uint256 indexed tokenId,
        uint256 co2Grams,
        string rarity,
        string certificationLevel
    );
    event CarbonRetired(
        address indexed owner,
        uint256 indexed tokenId,
        uint256 co2Grams,
        uint256 timestamp
    );
    event YieldClaimed(
        address indexed owner,
        uint256 indexed tokenId,
        uint256 yieldAmount
    );

    // ── Constructor ──────────────────────────────────────────────────────
    constructor(
        address _treasury,
        address _signer
    ) ERC721("ByeBut Carbon NFT Miner", "BYE-CARBON") {
        require(_treasury != address(0) && _signer != address(0), "Invalid addresses");

        treasuryAddress = _treasury;
        signerAddress = _signer;
        _nextTokenId = 1;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(MINTER_ROLE, msg.sender);
        _grantRole(POD_VERIFIER_ROLE, _signer);

        // Default yield rates (basis points per day per gram CO2)
        yieldRateBps["Starter"] = 1;
        yieldRateBps["Standard"] = 3;
        yieldRateBps["Premium"] = 7;
        yieldRateBps["Genesis"] = 15;
    }

    // ═══════════════════════════════════════════════════════════════
    // 1. MINTING (Direct & Signature-Verified)
    // ═══════════════════════════════════════════════════════════════

    /**
     * @notice Mintea un Carbon NFT directamente (solo MINTER_ROLE).
     */
    function mintCarbonNFT(
        address to,
        uint256 co2Grams,
        uint256 energySavedWh,
        uint256 hoursDisconnected,
        string calldata certificationLevel,
        string calldata rarity,
        string calldata uri
    ) external onlyRole(MINTER_ROLE) nonReentrant returns (uint256) {
        return _mintInternal(to, co2Grams, energySavedWh, hoursDisconnected, certificationLevel, rarity, uri);
    }

    /**
     * @notice Mintea con firma EIP-712 del backend (PoD verificado).
     */
    function mintWithSignature(
        address to,
        uint256 co2Grams,
        uint256 energySavedWh,
        uint256 hoursDisconnected,
        string calldata certificationLevel,
        string calldata rarity,
        string calldata uri,
        uint256 nonce,
        uint256 deadline,
        bytes calldata signature
    ) external nonReentrant returns (uint256) {
        require(block.timestamp <= deadline, "Signature expired");

        bytes32 nonceHash = keccak256(abi.encodePacked(to, nonce));
        require(!usedNonces[nonceHash], "Nonce already used");
        usedNonces[nonceHash] = true;

        // Verify signature
        bytes32 messageHash = keccak256(abi.encodePacked(
            to, co2Grams, energySavedWh, hoursDisconnected,
            certificationLevel, rarity, nonce, deadline
        ));
        bytes32 ethSignedHash = messageHash.toEthSignedMessageHash();
        address recoveredSigner = ethSignedHash.recover(signature);
        require(recoveredSigner == signerAddress, "Invalid signature");

        return _mintInternal(to, co2Grams, energySavedWh, hoursDisconnected, certificationLevel, rarity, uri);
    }

    function _mintInternal(
        address to,
        uint256 co2Grams,
        uint256 energySavedWh,
        uint256 hoursDisconnected,
        string calldata certificationLevel,
        string calldata rarity,
        string calldata uri
    ) internal returns (uint256) {
        uint256 tokenId = _nextTokenId++;
        _safeMint(to, tokenId);
        _setTokenURI(tokenId, uri);

        carbonCredits[tokenId] = CarbonCredit({
            co2Grams: co2Grams,
            energySavedWh: energySavedWh,
            hoursDisconnected: hoursDisconnected,
            certificationLevel: certificationLevel,
            rarity: rarity,
            issuedAt: block.timestamp,
            expiresAt: 0,
            isRetired: false,
            accruedYieldWei: 0,
            lastYieldClaim: block.timestamp
        });

        totalCO2MintedGrams += co2Grams;

        emit CarbonNFTMinted(to, tokenId, co2Grams, rarity, certificationLevel);
        return tokenId;
    }

    // ═══════════════════════════════════════════════════════════════
    // 2. YIELD GENERATION
    // ═══════════════════════════════════════════════════════════════

    /**
     * @notice Calcula el yield acumulado pendiente para un token.
     */
    function pendingYield(uint256 tokenId) public view returns (uint256) {
        CarbonCredit storage credit = carbonCredits[tokenId];
        if (credit.isRetired || credit.co2Grams == 0) return 0;

        uint256 elapsed = block.timestamp - credit.lastYieldClaim;
        uint256 dailyRate = yieldRateBps[credit.rarity];
        uint256 dailyYield = (credit.co2Grams * dailyRate) / 10_000;

        return (dailyYield * elapsed) / 1 days + credit.accruedYieldWei;
    }

    /**
     * @notice Claim yield acumulado. Emit event para que el backend ejecute el pago en $BYE.
     */
    function claimYield(uint256 tokenId) external nonReentrant {
        require(ownerOf(tokenId) == msg.sender, "Not the owner");
        uint256 yield_ = pendingYield(tokenId);
        require(yield_ > 0, "No yield to claim");

        carbonCredits[tokenId].accruedYieldWei = 0;
        carbonCredits[tokenId].lastYieldClaim = block.timestamp;

        emit YieldClaimed(msg.sender, tokenId, yield_);
    }

    // ═══════════════════════════════════════════════════════════════
    // 3. CARBON RETIREMENT (Burn Permanente)
    // ═══════════════════════════════════════════════════════════════

    /**
     * @notice Retira el crédito de carbono permanentemente (burn ecológico).
     */
    function retireCarbonNFT(uint256 tokenId) external nonReentrant {
        require(ownerOf(tokenId) == msg.sender, "Not the owner");
        CarbonCredit storage credit = carbonCredits[tokenId];
        require(!credit.isRetired, "Already retired");

        credit.isRetired = true;
        totalCO2RetiredGrams += credit.co2Grams;

        emit CarbonRetired(msg.sender, tokenId, credit.co2Grams, block.timestamp);
    }

    // ═══════════════════════════════════════════════════════════════
    // 4. ADMIN
    // ═══════════════════════════════════════════════════════════════

    function setYieldRate(string calldata rarity, uint256 bps) external onlyRole(DEFAULT_ADMIN_ROLE) {
        yieldRateBps[rarity] = bps;
    }

    function setSigner(address _newSigner) external onlyRole(DEFAULT_ADMIN_ROLE) {
        signerAddress = _newSigner;
    }

    function getNextTokenId() external view returns (uint256) {
        return _nextTokenId;
    }

    // ═══════════════════════════════════════════════════════════════
    // 5. OVERRIDES (Solidity requires)
    // ═══════════════════════════════════════════════════════════════

    function tokenURI(uint256 tokenId)
        public view override(ERC721, ERC721URIStorage) returns (string memory)
    {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(bytes4 interfaceId)
        public view override(ERC721, ERC721URIStorage, ERC721Enumerable, AccessControl) returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }

    function _update(address to, uint256 tokenId, address auth)
        internal override(ERC721, ERC721Enumerable) returns (address)
    {
        return super._update(to, tokenId, auth);
    }

    function _increaseBalance(address account, uint128 value)
        internal override(ERC721, ERC721Enumerable)
    {
        super._increaseBalance(account, value);
    }
}
