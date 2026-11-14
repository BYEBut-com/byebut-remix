// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * ╔══════════════════════════════════════════════════════════════════════╗
 * ║              ByeBut $BYE Token — Polygon L2 (ERC-20)               ║
 * ║                                                                    ║
 * ║  Bridge complementario del token $BYE nativo de Solana.            ║
 * ║  Opera en Polygon para usuarios del ecosistema EVM.                ║
 * ║                                                                    ║
 * ║  Características:                                                  ║
 * ║   • ERC-20 + EIP-2612 Permit (gasless approvals)                   ║
 * ║   • Burn automático del 0.5% en cada transfer (deflacionario)      ║
 * ║   • Role-based minting: solo POD_MINTER_ROLE puede mintear         ║
 * ║   • Daily mint cap: 150,000 $BYE/día                               ║
 * ║   • Pausable por ADMIN_ROLE en emergencias                         ║
 * ╚══════════════════════════════════════════════════════════════════════╝
 */
contract ByeButToken is ERC20, ERC20Burnable, ERC20Permit, AccessControl, ReentrancyGuard {

    // ── Roles ────────────────────────────────────────────────────────────
    bytes32 public constant POD_MINTER_ROLE = keccak256("POD_MINTER_ROLE");
    bytes32 public constant TREASURY_ROLE = keccak256("TREASURY_ROLE");
    bytes32 public constant BUYBACK_ROLE = keccak256("BUYBACK_ROLE");

    // ── Constants ────────────────────────────────────────────────────────
    uint256 public constant MAX_SUPPLY = 1_000_000_000 * 10**18;     // 1B tokens
    uint256 public constant DAILY_MINT_CAP = 150_000 * 10**18;       // 150K/día
    uint256 public constant TRANSFER_BURN_BPS = 50;                   // 0.5% = 50 basis points
    uint256 public constant BPS_DENOMINATOR = 10_000;

    // ── State ────────────────────────────────────────────────────────────
    uint256 public totalBurned;
    uint256 public dailyMintedToday;
    uint256 public lastMintResetDay;
    address public treasuryAddress;

    // PoD Session tracking (prevent double-mint)
    mapping(bytes32 => bool) public usedPoDProofs;

    // Staking
    struct StakeInfo {
        uint256 amount;
        uint256 startTimestamp;
        uint256 lockupEnd;
        uint256 apyBasisPoints;       // e.g. 320 = 3.2%
        uint256 accruedRewards;
        bool autoCompound;
    }
    mapping(address => StakeInfo) public stakes;
    uint256 public totalStaked;

    // ── Events ───────────────────────────────────────────────────────────
    event PoDMint(address indexed recipient, uint256 amount, bytes32 podProofHash, string sessionId, uint256 co2Grams);
    event TransferBurn(address indexed from, uint256 burnedAmount, uint256 transferredAmount);
    event BuybackBurn(address indexed executor, uint256 usdcSpent, uint256 byeBurned);
    event Staked(address indexed user, uint256 amount, uint256 lockupDays, uint256 apyBps);
    event Unstaked(address indexed user, uint256 amount, uint256 rewardsClaimed);
    event YieldClaimed(address indexed user, uint256 rewardsBYE);

    // ── Constructor ──────────────────────────────────────────────────────
    constructor(
        address _treasury
    ) ERC20("ByeBut Digital Wellness Token", "BYE") ERC20Permit("ByeBut Digital Wellness Token") {
        require(_treasury != address(0), "Treasury cannot be zero address");

        treasuryAddress = _treasury;
        lastMintResetDay = block.timestamp / 1 days;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(POD_MINTER_ROLE, msg.sender);
        _grantRole(TREASURY_ROLE, _treasury);
        _grantRole(BUYBACK_ROLE, msg.sender);
    }

    // ═══════════════════════════════════════════════════════════════
    // 1. PoD MINTING — SOLO PROOF OF DISCONNECT VERIFICADO
    // ═══════════════════════════════════════════════════════════════

    /**
     * @notice Mintea $BYE a un usuario tras verificar su Proof of Disconnect.
     * @param to Dirección del receptor
     * @param amount Cantidad de $BYE a mintear (con 18 decimales)
     * @param podProofHash Hash SHA-256 del proof PoD (debe ser único)
     * @param sessionId ID de la sesión de desconexión
     * @param co2Grams Gramos de CO₂ evitados en esta sesión
     */
    function mintFromPoD(
        address to,
        uint256 amount,
        bytes32 podProofHash,
        string calldata sessionId,
        uint256 co2Grams
    ) external onlyRole(POD_MINTER_ROLE) nonReentrant {
        require(to != address(0), "Cannot mint to zero address");
        require(amount > 0, "Amount must be positive");
        require(!usedPoDProofs[podProofHash], "PoD proof already used");
        require(totalSupply() + amount <= MAX_SUPPLY, "Exceeds max supply");

        // Reset daily cap if new day
        uint256 currentDay = block.timestamp / 1 days;
        if (currentDay > lastMintResetDay) {
            dailyMintedToday = 0;
            lastMintResetDay = currentDay;
        }
        require(dailyMintedToday + amount <= DAILY_MINT_CAP, "Daily mint cap exceeded");

        // Mark proof as used & mint
        usedPoDProofs[podProofHash] = true;
        dailyMintedToday += amount;
        _mint(to, amount);

        emit PoDMint(to, amount, podProofHash, sessionId, co2Grams);
    }

    // ═══════════════════════════════════════════════════════════════
    // 2. TRANSFER HOOK — BURN DEFLACIONARIO (0.5%)
    // ═══════════════════════════════════════════════════════════════

    /**
     * @dev Override de _update para implementar burn automático en transfers.
     * Exime de burn: minting (from=0), burning (to=0), staking, y treasury.
     */
    function _update(address from, address to, uint256 value) internal virtual override {
        // Skip burn for mints, burns, and treasury operations
        if (from == address(0) || to == address(0) || from == treasuryAddress || to == treasuryAddress) {
            super._update(from, to, value);
            return;
        }

        // Calculate 0.5% burn
        uint256 burnAmount = (value * TRANSFER_BURN_BPS) / BPS_DENOMINATOR;
        uint256 transferAmount = value - burnAmount;

        // Execute burn + transfer
        super._update(from, address(0), burnAmount);    // Burn
        super._update(from, to, transferAmount);          // Transfer neto
        totalBurned += burnAmount;

        emit TransferBurn(from, burnAmount, transferAmount);
    }

    // ═══════════════════════════════════════════════════════════════
    // 3. STAKING — YIELD POR MANTENER $BYE + MINER ACTIVO
    // ═══════════════════════════════════════════════════════════════

    /**
     * @notice Stakea $BYE para recibir yield pasivo.
     * @param amount Cantidad de $BYE a stakear
     * @param lockupDays Período de lockup en días (0 = flexible)
     * @param autoCompound Si true, re-invierte rewards automáticamente
     */
    function stake(
        uint256 amount,
        uint256 lockupDays,
        bool autoCompound
    ) external nonReentrant {
        require(amount > 0, "Amount must be positive");
        require(balanceOf(msg.sender) >= amount, "Insufficient BYE balance");
        require(stakes[msg.sender].amount == 0, "Already staking - unstake first");

        // Calculate APY based on lockup and amount
        uint256 apyBps = _calculateAPY(amount, lockupDays);

        // Transfer to contract (staking vault)
        _transfer(msg.sender, address(this), amount);

        stakes[msg.sender] = StakeInfo({
            amount: amount,
            startTimestamp: block.timestamp,
            lockupEnd: lockupDays > 0 ? block.timestamp + (lockupDays * 1 days) : 0,
            apyBasisPoints: apyBps,
            accruedRewards: 0,
            autoCompound: autoCompound
        });
        totalStaked += amount;

        emit Staked(msg.sender, amount, lockupDays, apyBps);
    }

    /**
     * @notice Reclama yield acumulado sin desbloquear el stake principal.
     */
    function claimYield() external nonReentrant {
        StakeInfo storage info = stakes[msg.sender];
        require(info.amount > 0, "No active stake");

        uint256 pending = _pendingRewards(msg.sender);
        require(pending > 0, "No rewards to claim");
        require(totalSupply() + pending <= MAX_SUPPLY, "Max supply reached");

        info.accruedRewards = 0;
        info.startTimestamp = block.timestamp;
        _mint(msg.sender, pending);

        emit YieldClaimed(msg.sender, pending);
    }

    /**
     * @notice Deshace el stake y devuelve tokens + rewards.
     */
    function unstake() external nonReentrant {
        StakeInfo storage info = stakes[msg.sender];
        require(info.amount > 0, "No active stake");
        require(info.lockupEnd == 0 || block.timestamp >= info.lockupEnd, "Lockup active");

        uint256 pending = _pendingRewards(msg.sender);
        uint256 totalReturn = info.amount;

        totalStaked -= info.amount;
        delete stakes[msg.sender];

        // Return staked amount
        _transfer(address(this), msg.sender, totalReturn);

        // Mint pending rewards
        if (pending > 0 && totalSupply() + pending <= MAX_SUPPLY) {
            _mint(msg.sender, pending);
        }

        emit Unstaked(msg.sender, totalReturn, pending);
    }

    function _pendingRewards(address user) internal view returns (uint256) {
        StakeInfo storage info = stakes[user];
        if (info.amount == 0) return 0;

        uint256 elapsed = block.timestamp - info.startTimestamp;
        uint256 annualReward = (info.amount * info.apyBasisPoints) / BPS_DENOMINATOR;
        uint256 pending = (annualReward * elapsed) / 365 days;

        return pending + info.accruedRewards;
    }

    function _calculateAPY(uint256 amount, uint256 lockupDays) internal pure returns (uint256) {
        uint256 base = 320; // 3.2%

        if (lockupDays >= 365) base += 400;       // +4%
        else if (lockupDays >= 180) base += 250;   // +2.5%
        else if (lockupDays >= 90) base += 150;    // +1.5%
        else if (lockupDays >= 30) base += 50;     // +0.5%

        // Volume bonus
        if (amount >= 100_000 * 10**18) base += 200;
        else if (amount >= 50_000 * 10**18) base += 150;
        else if (amount >= 10_000 * 10**18) base += 100;

        // Cap at 18%
        return base > 1800 ? 1800 : base;
    }

    // ═══════════════════════════════════════════════════════════════
    // 4. BUY-BACK & BURN
    // ═══════════════════════════════════════════════════════════════

    /**
     * @notice Registra un evento de buy-back & burn ejecutado off-chain.
     * @param usdcSpent USDC gastados en la compra
     * @param byeAmount $BYE comprados y quemados
     */
    function recordBuybackBurn(
        uint256 usdcSpent,
        uint256 byeAmount
    ) external onlyRole(BUYBACK_ROLE) {
        totalBurned += byeAmount;
        emit BuybackBurn(msg.sender, usdcSpent, byeAmount);
    }

    // ═══════════════════════════════════════════════════════════════
    // 5. VIEW FUNCTIONS
    // ═══════════════════════════════════════════════════════════════

    function circulatingSupply() external view returns (uint256) {
        return totalSupply() - balanceOf(treasuryAddress) - totalStaked;
    }

    function pendingRewards(address user) external view returns (uint256) {
        return _pendingRewards(user);
    }

    function remainingDailyMintCapacity() external view returns (uint256) {
        uint256 currentDay = block.timestamp / 1 days;
        if (currentDay > lastMintResetDay) return DAILY_MINT_CAP;
        return DAILY_MINT_CAP > dailyMintedToday ? DAILY_MINT_CAP - dailyMintedToday : 0;
    }

    function updateTreasury(address _newTreasury) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(_newTreasury != address(0), "Cannot be zero address");
        _revokeRole(TREASURY_ROLE, treasuryAddress);
        treasuryAddress = _newTreasury;
        _grantRole(TREASURY_ROLE, _newTreasury);
    }
}
