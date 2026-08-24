// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./CarbonNFT.sol";

/**
 * @title CarbonMarketplace
 * @dev Non-custodial, decentralized marketplace for Carbon NFT Miners with 5% marketplace fee
 * and 2.5% creator/user impact royalty.
 */
contract CarbonMarketplace {
    address public owner;
    address payable public feeRecipient;
    uint256 public marketplaceFeeBps = 500; // 5% fee (500 basis points)
    uint256 public creatorRoyaltyBps = 250;  // 2.5% royalty (250 basis points)

    struct Listing {
        uint256 tokenId;
        address payable seller;
        address payable creator;
        uint256 priceWei;
        bool isActive;
        bool isAuction;
        uint256 auctionEndTime;
        address payable highestBidder;
        uint256 highestBid;
    }

    CarbonNFT public nftContract;
    mapping(uint256 => Listing) public listings;
    mapping(uint256 => mapping(address => uint256)) public pendingReturns;

    event ItemListed(uint256 indexed tokenId, address indexed seller, uint256 priceWei, bool isAuction);
    event ItemSold(uint256 indexed tokenId, address indexed buyer, address indexed seller, uint256 priceWei);
    event ListingCancelled(uint256 indexed tokenId, address indexed seller);
    event PriceUpdated(uint256 indexed tokenId, uint256 newPriceWei);
    event BidPlaced(uint256 indexed tokenId, address indexed bidder, uint256 amount);
    event AuctionEnded(uint256 indexed tokenId, address indexed winner, uint256 finalPrice);

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner permitted");
        _;
    }

    constructor(address _nftAddress, address payable _feeRecipient) {
        owner = msg.sender;
        nftContract = CarbonNFT(_nftAddress);
        feeRecipient = _feeRecipient != address(0) ? _feeRecipient : payable(msg.sender);
    }

    function listNFT(uint256 tokenId, uint256 priceWei, bool isAuction, uint256 auctionDuration) external {
        require(priceWei > 0, "Price must be greater than zero");
        require(nftContract.ownerOf(tokenId) == msg.sender, "Sender must own the NFT");
        require(
            nftContract.isApprovedForAll(msg.sender, address(this)) || nftContract.getApproved(tokenId) == address(this),
            "Marketplace not approved for NFT"
        );

        listings[tokenId] = Listing({
            tokenId: tokenId,
            seller: payable(msg.sender),
            creator: payable(msg.sender),
            priceWei: priceWei,
            isActive: true,
            isAuction: isAuction,
            auctionEndTime: isAuction ? block.timestamp + auctionDuration : 0,
            highestBidder: payable(address(0)),
            highestBid: 0
        });

        emit ItemListed(tokenId, msg.sender, priceWei, isAuction);
    }

    function buyNFT(uint256 tokenId) external payable {
        Listing storage listing = listings[tokenId];
        require(listing.isActive, "Listing is not active");
        require(!listing.isAuction, "Item is on auction");
        require(msg.value >= listing.priceWei, "Insufficient payment");

        listing.isActive = false;

        uint256 totalAmount = msg.value;
        uint256 fee = (totalAmount * marketplaceFeeBps) / 10000;
        uint256 royalty = (totalAmount * creatorRoyaltyBps) / 10000;
        uint256 sellerAmount = totalAmount - fee - royalty;

        // Transfers
        (bool feeSuccess, ) = feeRecipient.call{value: fee}("");
        require(feeSuccess, "Fee transfer failed");

        (bool royaltySuccess, ) = listing.creator.call{value: royalty}("");
        require(royaltySuccess, "Royalty transfer failed");

        (bool sellerSuccess, ) = listing.seller.call{value: sellerAmount}("");
        require(sellerSuccess, "Seller transfer failed");

        nftContract.safeTransferFrom(listing.seller, msg.sender, tokenId);

        emit ItemSold(tokenId, msg.sender, listing.seller, totalAmount);
    }

    function placeBid(uint256 tokenId) external payable {
        Listing storage listing = listings[tokenId];
        require(listing.isActive && listing.isAuction, "Not active auction");
        require(block.timestamp < listing.auctionEndTime, "Auction ended");
        require(msg.value > listing.highestBid && msg.value >= listing.priceWei, "Bid too low");

        if (listing.highestBidder != address(0)) {
            pendingReturns[tokenId][listing.highestBidder] += listing.highestBid;
        }

        listing.highestBidder = payable(msg.sender);
        listing.highestBid = msg.value;

        emit BidPlaced(tokenId, msg.sender, msg.value);
    }

    function withdrawBid(uint256 tokenId) external {
        uint256 amount = pendingReturns[tokenId][msg.sender];
        require(amount > 0, "No pending returns");

        pendingReturns[tokenId][msg.sender] = 0;
        (bool success, ) = payable(msg.sender).call{value: amount}("");
        require(success, "Withdraw failed");
    }

    function endAuction(uint256 tokenId) external {
        Listing storage listing = listings[tokenId];
        require(listing.isActive && listing.isAuction, "Not active auction");
        require(block.timestamp >= listing.auctionEndTime, "Auction has not ended yet");

        listing.isActive = false;

        if (listing.highestBidder != address(0)) {
            uint256 totalAmount = listing.highestBid;
            uint256 fee = (totalAmount * marketplaceFeeBps) / 10000;
            uint256 royalty = (totalAmount * creatorRoyaltyBps) / 10000;
            uint256 sellerAmount = totalAmount - fee - royalty;

            (bool feeSuccess, ) = feeRecipient.call{value: fee}("");
            require(feeSuccess, "Fee transfer failed");

            (bool royaltySuccess, ) = listing.creator.call{value: royalty}("");
            require(royaltySuccess, "Royalty transfer failed");

            (bool sellerSuccess, ) = listing.seller.call{value: sellerAmount}("");
            require(sellerSuccess, "Seller transfer failed");

            nftContract.safeTransferFrom(listing.seller, listing.highestBidder, tokenId);

            emit AuctionEnded(tokenId, listing.highestBidder, totalAmount);
            emit ItemSold(tokenId, listing.highestBidder, listing.seller, totalAmount);
        } else {
            emit ListingCancelled(tokenId, listing.seller);
        }
    }

    function cancelListing(uint256 tokenId) external {
        Listing storage listing = listings[tokenId];
        require(listing.isActive, "Listing is not active");
        require(listing.seller == msg.sender || msg.sender == owner, "Unauthorized");
        require(!listing.isAuction || listing.highestBidder == address(0), "Cannot cancel active bid auction");

        listing.isActive = false;
        emit ListingCancelled(tokenId, listing.seller);
    }

    function setMarketplaceFee(uint256 newFeeBps) external onlyOwner {
        require(newFeeBps <= 1000, "Fee cannot exceed 10%");
        marketplaceFeeBps = newFeeBps;
    }
}
