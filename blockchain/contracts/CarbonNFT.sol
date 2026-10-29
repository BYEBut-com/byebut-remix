// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title CarbonNFT
 * @dev ERC-721 Non-Fungible Token representing verified avoided CO2 emissions
 * from Proof of Disconnection (PoD) digital wellness, secured by EIP-712 cryptographic notarization.
 */

interface IERC165 {
    function supportsInterface(bytes4 interfaceId) external view returns (bool);
}

interface IERC721 is IERC165 {
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);

    function balanceOf(address owner) external view returns (uint256 balance);
    function ownerOf(uint256 tokenId) external view returns (address owner);
    function safeTransferFrom(address from, address to, uint256 tokenId, bytes calldata data) external;
    function safeTransferFrom(address from, address to, uint256 tokenId) external;
    function transferFrom(address from, address to, uint256 tokenId) external;
    function approve(address to, uint256 tokenId) external;
    function setApprovalForAll(address operator, bool approved) external;
    function getApproved(uint256 tokenId) external view returns (address operator);
    function isApprovedForAll(address owner, address operator) external view returns (bool);
}

interface IERC721Metadata is IERC721 {
    function name() external view returns (string memory);
    function symbol() external view returns (string memory);
    function tokenURI(uint256 tokenId) external view returns (string memory);
}

interface IERC721Receiver {
    function onERC721Received(address operator, address from, uint256 tokenId, bytes calldata data) external returns (bytes4);
}

contract CarbonNFT is IERC721Metadata {
    string private _name = "ByeBut Carbon Miner";
    string private _symbol = "BBCARBON";

    address public owner;
    address public notarySigner; // Address authorized to sign EIP-712 notarized mints
    uint256 public nextTokenId = 1;

    // EIP-712 Typehashes and Domain Separator
    bytes32 public DOMAIN_SEPARATOR;
    bytes32 public constant EIP712_DOMAIN_TYPEHASH = keccak256(
        "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
    );
    bytes32 public constant MINT_TYPEHASH = keccak256(
        "MintRequest(address to,uint256 co2Grams,uint256 energySavedKWh,uint256 hoursDisconnected,string certificationLevel,string rarity,string tokenUri,uint256 nonce,uint256 deadline)"
    );

    struct CarbonCredit {
        uint256 co2Grams;
        uint256 energySavedKWh;
        uint256 hoursDisconnected;
        string certificationLevel; // Basic, Silver, Gold, Platinum
        string rarity;             // Starter, Standard, Premium, Genesis
        uint256 issuedAt;
        uint256 expiresAt;
        bool isRetired;
        string tokenUri;
    }

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;
    mapping(uint256 => address) private _tokenApprovals;
    mapping(address => mapping(address => bool)) private _operatorApprovals;
    mapping(uint256 => CarbonCredit) public carbonCredits;
    mapping(uint256 => bool) public usedNonces;

    uint256 public totalCO2RetiredGrams;
    uint256 public totalCO2MintedGrams;

    event Minted(address indexed to, uint256 indexed tokenId, uint256 co2Grams, string rarity);
    event Retired(address indexed owner, uint256 indexed tokenId, uint256 co2Grams, uint256 timestamp);
    event MetadataUpdated(uint256 indexed tokenId, string tokenUri);
    event NotaryChanged(address indexed oldNotary, address indexed newNotary);

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner allowed");
        _;
    }

    constructor() {
        owner = msg.sender;
        notarySigner = msg.sender;

        DOMAIN_SEPARATOR = keccak256(
            abi.encode(
                EIP712_DOMAIN_TYPEHASH,
                keccak256(bytes(_name)),
                keccak256(bytes("1")),
                block.chainid,
                address(this)
            )
        );
    }

    function setNotarySigner(address newNotary) external onlyOwner {
        require(newNotary != address(0), "Invalid notary address");
        emit NotaryChanged(notarySigner, newNotary);
        notarySigner = newNotary;
    }

    function name() external view override returns (string memory) {
        return _name;
    }

    function symbol() external view override returns (string memory) {
        return _symbol;
    }

    function tokenURI(uint256 tokenId) external view override returns (string memory) {
        require(_owners[tokenId] != address(0), "Token does not exist");
        return carbonCredits[tokenId].tokenUri;
    }

    function balanceOf(address tokenOwner) external view override returns (uint256) {
        require(tokenOwner != address(0), "Address zero is not valid owner");
        return _balances[tokenOwner];
    }

    function ownerOf(uint256 tokenId) public view override returns (address) {
        address tokenOwner = _owners[tokenId];
        require(tokenOwner != address(0), "Token does not exist");
        return tokenOwner;
    }

    /**
     * @notice Direct mint by protocol owner or authorized minter
     */
    function mintCarbonNFT(
        address to,
        uint256 co2Grams,
        uint256 energySavedKWh,
        uint256 hoursDisconnected,
        string memory certificationLevel,
        string memory rarity,
        string memory uri
    ) external onlyOwner returns (uint256) {
        return _executeMint(to, co2Grams, energySavedKWh, hoursDisconnected, certificationLevel, rarity, uri);
    }

    /**
     * @notice Mint with EIP-712 Cryptographic Notary Signature
     * Users can mint directly on-chain by providing a cryptographic proof signed by ByeBut backend
     */
    function mintWithSignature(
        address to,
        uint256 co2Grams,
        uint256 energySavedKWh,
        uint256 hoursDisconnected,
        string memory certificationLevel,
        string memory rarity,
        string memory uri,
        uint256 nonce,
        uint256 deadline,
        bytes memory signature
    ) external returns (uint256) {
        require(block.timestamp <= deadline, "Signature expired");
        require(!usedNonces[nonce], "Nonce already used");
        require(to == msg.sender || msg.sender == owner, "Unauthorized recipient");

        bytes32 structHash = keccak256(
            abi.encode(
                MINT_TYPEHASH,
                to,
                co2Grams,
                energySavedKWh,
                hoursDisconnected,
                keccak256(bytes(certificationLevel)),
                keccak256(bytes(rarity)),
                keccak256(bytes(uri)),
                nonce,
                deadline
            )
        );

        bytes32 digest = keccak256(
            abi.encodePacked("\x19\x01", DOMAIN_SEPARATOR, structHash)
        );

        address signer = _recoverSigner(digest, signature);
        require(signer == notarySigner, "Invalid notary signature");

        usedNonces[nonce] = true;

        return _executeMint(to, co2Grams, energySavedKWh, hoursDisconnected, certificationLevel, rarity, uri);
    }

    function _executeMint(
        address to,
        uint256 co2Grams,
        uint256 energySavedKWh,
        uint256 hoursDisconnected,
        string memory certificationLevel,
        string memory rarity,
        string memory uri
    ) internal returns (uint256) {
        require(to != address(0), "Cannot mint to zero address");
        require(co2Grams > 0, "CO2 grams must be greater than zero");

        uint256 tokenId = nextTokenId++;

        _owners[tokenId] = to;
        _balances[to] += 1;

        carbonCredits[tokenId] = CarbonCredit({
            co2Grams: co2Grams,
            energySavedKWh: energySavedKWh,
            hoursDisconnected: hoursDisconnected,
            certificationLevel: certificationLevel,
            rarity: rarity,
            issuedAt: block.timestamp,
            expiresAt: block.timestamp + 365 days,
            isRetired: false,
            tokenUri: uri
        });

        totalCO2MintedGrams += co2Grams;

        emit Transfer(address(0), to, tokenId);
        emit Minted(to, tokenId, co2Grams, rarity);

        return tokenId;
    }

    function _recoverSigner(bytes32 digest, bytes memory signature) internal pure returns (address) {
        require(signature.length == 65, "Invalid signature length");

        bytes32 r;
        bytes32 s;
        uint8 v;

        assembly {
            r := mload(add(signature, 32))
            s := mload(add(signature, 64))
            v := byte(0, mload(add(signature, 96)))
        }

        if (v < 27) {
            v += 27;
        }

        require(v == 27 || v == 28, "Invalid signature 'v' value");

        return ecrecover(digest, v, r, s);
    }

    function retireCarbonNFT(uint256 tokenId) external {
        address tokenOwner = ownerOf(tokenId);
        require(msg.sender == tokenOwner || msg.sender == owner, "Not authorized to retire");
        require(!carbonCredits[tokenId].isRetired, "Already retired");

        carbonCredits[tokenId].isRetired = true;
        totalCO2RetiredGrams += carbonCredits[tokenId].co2Grams;

        emit Retired(tokenOwner, tokenId, carbonCredits[tokenId].co2Grams, block.timestamp);
    }

    function getYieldRate(uint256 tokenId) external view returns (uint256) {
        require(_owners[tokenId] != address(0), "Token does not exist");
        CarbonCredit memory credit = carbonCredits[tokenId];
        if (credit.isRetired) return 0;

        // Base yield is 0.1% daily (in basis points: 10 bips)
        uint256 baseYield = (credit.co2Grams * 10) / 10000;
        return baseYield;
    }

    function approve(address to, uint256 tokenId) external override {
        address tokenOwner = ownerOf(tokenId);
        require(msg.sender == tokenOwner || isApprovedForAll(tokenOwner, msg.sender), "Not authorized");
        _tokenApprovals[tokenId] = to;
        emit Approval(tokenOwner, to, tokenId);
    }

    function getApproved(uint256 tokenId) public view override returns (address) {
        require(_owners[tokenId] != address(0), "Token does not exist");
        return _tokenApprovals[tokenId];
    }

    function setApprovalForAll(address operator, bool approved) external override {
        require(operator != msg.sender, "Approve to caller");
        _operatorApprovals[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }

    function isApprovedForAll(address tokenOwner, address operator) public view override returns (bool) {
        return _operatorApprovals[tokenOwner][operator];
    }

    function transferFrom(address from, address to, uint256 tokenId) public override {
        require(_isApprovedOrOwner(msg.sender, tokenId), "Caller not owner or approved");
        _transfer(from, to, tokenId);
    }

    function safeTransferFrom(address from, address to, uint256 tokenId) external override {
        safeTransferFrom(from, to, tokenId, "");
    }

    function safeTransferFrom(address from, address to, uint256 tokenId, bytes memory data) public override {
        transferFrom(from, to, tokenId);
        if (_isContract(to)) {
            try IERC721Receiver(to).onERC721Received(msg.sender, from, tokenId, data) returns (bytes4 retval) {
                require(retval == IERC721Receiver.onERC721Received.selector, "Transfer to non ERC721Receiver");
            } catch {
                revert("Transfer to non ERC721Receiver");
            }
        }
    }

    function _isApprovedOrOwner(address spender, uint256 tokenId) internal view returns (bool) {
        address tokenOwner = ownerOf(tokenId);
        return (spender == tokenOwner || isApprovedForAll(tokenOwner, spender) || getApproved(tokenId) == spender);
    }

    function _transfer(address from, address to, uint256 tokenId) internal {
        require(ownerOf(tokenId) == from, "Transfer from incorrect owner");
        require(to != address(0), "Transfer to zero address");

        delete _tokenApprovals[tokenId];
        _balances[from] -= 1;
        _balances[to] += 1;
        _owners[tokenId] = to;

        emit Transfer(from, to, tokenId);
    }

    function _isContract(address account) internal view returns (bool) {
        return account.code.length > 0;
    }

    function supportsInterface(bytes4 interfaceId) external pure override returns (bool) {
        return interfaceId == 0x80ac58cd // ERC721
            || interfaceId == 0x5b5e139f // ERC721Metadata
            || interfaceId == 0x01ffc9a7; // ERC165
    }
}
