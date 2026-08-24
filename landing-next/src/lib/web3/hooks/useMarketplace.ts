/**
 * useMarketplace — Hooks para interactuar con CarbonMarketplace.sol
 *
 * Incluye:
 *  - useListingInfo: leer datos de un listing
 *  - useListNFT: publicar un NFT a la venta
 *  - useBuyNFT: comprar un NFT listado
 *  - useCancelListing: cancelar una venta
 */

'use client';

import {
  useReadContract,
  useWriteContract,
  useWaitForTransactionReceipt,
  useAccount,
} from 'wagmi';
import { polygonAmoy } from 'wagmi/chains';
import {
  carbonMarketplaceAbi,
  carbonNFTAbi,
  CARBON_MARKETPLACE_ADDRESS,
  CARBON_NFT_ADDRESS,
  isContractDeployed,
} from '../contracts';

// ─── Leer info de un listing ─────────────────────────────────────────────────

export function useListingInfo(tokenId: bigint | undefined) {
  const { chainId } = useAccount();
  const contractAddress = CARBON_MARKETPLACE_ADDRESS[chainId ?? polygonAmoy.id]
    ?? CARBON_MARKETPLACE_ADDRESS[polygonAmoy.id];
  const deployed = isContractDeployed(contractAddress);

  const { data, isLoading, refetch } = useReadContract({
    address: contractAddress,
    abi: carbonMarketplaceAbi,
    functionName: 'listings',
    args: tokenId !== undefined ? [tokenId] : undefined,
    query: { enabled: deployed && tokenId !== undefined },
  });

  return {
    seller: data?.[0] as `0x${string}` | undefined,
    price: data?.[1] as bigint | undefined,
    isActive: data?.[2] as boolean | undefined,
    isLoading,
    isDeployed: deployed,
    refetch,
  };
}

// ─── Publicar NFT a la venta ─────────────────────────────────────────────────

export function useListNFT() {
  const { chainId } = useAccount();
  const marketplaceAddress = CARBON_MARKETPLACE_ADDRESS[chainId ?? polygonAmoy.id]
    ?? CARBON_MARKETPLACE_ADDRESS[polygonAmoy.id];
  const nftAddress = CARBON_NFT_ADDRESS[chainId ?? polygonAmoy.id]
    ?? CARBON_NFT_ADDRESS[polygonAmoy.id];
  const deployed = isContractDeployed(marketplaceAddress);

  // Step 1: approve marketplace en el NFT contract
  const {
    writeContract: approveNFT,
    data: approveTxHash,
    isPending: isApproving,
  } = useWriteContract();

  const { isSuccess: approveSuccess } = useWaitForTransactionReceipt({
    hash: approveTxHash,
  });

  // Step 2: listNFT en marketplace (se llama después del approve)
  const {
    writeContract: listOnMarketplace,
    data: listTxHash,
    isPending: isListing,
    isError,
    error,
  } = useWriteContract();

  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash: listTxHash,
  });

  const listNFT = (tokenId: bigint, priceWei: bigint) => {
    if (!deployed) return;
    // Primero aprueba al marketplace para mover el NFT
    approveNFT({
      address: nftAddress,
      abi: carbonNFTAbi,
      functionName: 'approve',
      args: [marketplaceAddress, tokenId],
    });
  };

  // Cuando el approve fue confirmado, lanzamos el listing
  const confirmListing = (tokenId: bigint, priceWei: bigint) => {
    if (!deployed || !approveSuccess) return;
    listOnMarketplace({
      address: marketplaceAddress,
      abi: carbonMarketplaceAbi,
      functionName: 'listNFT',
      args: [tokenId, priceWei],
    });
  };

  return {
    listNFT,
    confirmListing,
    approveSuccess,
    isApproving,
    isListing,
    isConfirming,
    isSuccess,
    isError,
    error,
    isDeployed: deployed,
  };
}

// ─── Comprar un NFT ───────────────────────────────────────────────────────────

export function useBuyNFT() {
  const { chainId } = useAccount();
  const contractAddress = CARBON_MARKETPLACE_ADDRESS[chainId ?? polygonAmoy.id]
    ?? CARBON_MARKETPLACE_ADDRESS[polygonAmoy.id];
  const deployed = isContractDeployed(contractAddress);

  const {
    writeContract,
    data: txHash,
    isPending,
    isError,
    error,
  } = useWriteContract();

  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash: txHash,
  });

  const buyNFT = (tokenId: bigint, priceWei: bigint) => {
    if (!deployed) return;
    writeContract({
      address: contractAddress,
      abi: carbonMarketplaceAbi,
      functionName: 'buyNFT',
      args: [tokenId],
      value: priceWei,
    });
  };

  return {
    buyNFT,
    isPending,
    isConfirming,
    isSuccess,
    isError,
    error,
    txHash,
    isDeployed: deployed,
  };
}

// ─── Cancelar un listing ─────────────────────────────────────────────────────

export function useCancelListing() {
  const { chainId } = useAccount();
  const contractAddress = CARBON_MARKETPLACE_ADDRESS[chainId ?? polygonAmoy.id]
    ?? CARBON_MARKETPLACE_ADDRESS[polygonAmoy.id];
  const deployed = isContractDeployed(contractAddress);

  const {
    writeContract,
    data: txHash,
    isPending,
    isError,
    error,
  } = useWriteContract();

  const { isSuccess } = useWaitForTransactionReceipt({ hash: txHash });

  const cancelListing = (tokenId: bigint) => {
    if (!deployed) return;
    writeContract({
      address: contractAddress,
      abi: carbonMarketplaceAbi,
      functionName: 'cancelListing',
      args: [tokenId],
    });
  };

  return { cancelListing, isPending, isSuccess, isError, error, isDeployed: deployed };
}
