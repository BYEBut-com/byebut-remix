/**
 * useNFTBalance — Hook para leer el balance de Carbon NFTs de un address
 *
 * Usa wagmi v2 useReadContract. Si el contrato no está deployed
 * (address = zero address), devuelve 0 sin errores.
 */

'use client';

import { useReadContract, useAccount } from 'wagmi';
import { polygonAmoy, polygon } from 'wagmi/chains';
import { carbonNFTAbi, CARBON_NFT_ADDRESS, isContractDeployed } from '../contracts';

interface NFTBalanceResult {
  balance: bigint;
  isLoading: boolean;
  isError: boolean;
  isDeployed: boolean;
  refetch: () => void;
}

export function useNFTBalance(overrideAddress?: `0x${string}`): NFTBalanceResult {
  const { address, chainId } = useAccount();
  const targetAddress = overrideAddress ?? address;

  const contractAddress = CARBON_NFT_ADDRESS[chainId ?? polygonAmoy.id]
    ?? CARBON_NFT_ADDRESS[polygonAmoy.id];

  const deployed = isContractDeployed(contractAddress);

  const { data, isLoading, isError, refetch } = useReadContract({
    address: contractAddress,
    abi: carbonNFTAbi,
    functionName: 'balanceOf',
    args: targetAddress ? [targetAddress] : undefined,
    query: {
      enabled: deployed && !!targetAddress,
    },
  });

  return {
    balance: data ?? BigInt(0),
    isLoading: deployed ? isLoading : false,
    isError: deployed ? isError : false,
    isDeployed: deployed,
    refetch,
  };
}

/**
 * useNFTStats — Lee estadísticas globales del contrato (total CO2 minted/retired)
 */
export function useNFTStats() {
  const { chainId } = useAccount();
  const contractAddress = CARBON_NFT_ADDRESS[chainId ?? polygonAmoy.id]
    ?? CARBON_NFT_ADDRESS[polygonAmoy.id];
  const deployed = isContractDeployed(contractAddress);

  const { data: totalMinted } = useReadContract({
    address: contractAddress,
    abi: carbonNFTAbi,
    functionName: 'totalCO2MintedGrams',
    query: { enabled: deployed },
  });

  const { data: totalRetired } = useReadContract({
    address: contractAddress,
    abi: carbonNFTAbi,
    functionName: 'totalCO2RetiredGrams',
    query: { enabled: deployed },
  });

  return {
    totalCO2MintedKg: totalMinted ? Number(totalMinted) / 1000 : null,
    totalCO2RetiredKg: totalRetired ? Number(totalRetired) / 1000 : null,
    isDeployed: deployed,
  };
}
