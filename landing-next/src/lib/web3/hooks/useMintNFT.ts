/**
 * useMintNFT — Hook para mintear Carbon NFTs on-chain
 *
 * Wrappea useWriteContract de wagmi v2 con lógica de error handling
 * y estados de carga amigables. Solo el minter autorizado puede llamar
 * mintCarbonNFT en el contrato.
 */

'use client';

import { useWriteContract, useWaitForTransactionReceipt, useAccount } from 'wagmi';
import { parseEther } from 'viem';
import { polygonAmoy } from 'wagmi/chains';
import { carbonNFTAbi, CARBON_NFT_ADDRESS, isContractDeployed } from '../contracts';

interface MintParams {
  toAddress: `0x${string}`;
  co2Grams: bigint;
  energySavedKWh: bigint;
  hoursDisconnected: bigint;
  certificationLevel: string;
  rarity: string;
  uri: string;
}

interface MintResult {
  mint: (params: MintParams) => void;
  isPending: boolean;
  isConfirming: boolean;
  isSuccess: boolean;
  isError: boolean;
  error: Error | null;
  txHash: `0x${string}` | undefined;
  isDeployed: boolean;
}

export function useMintNFT(): MintResult {
  const { chainId } = useAccount();

  const contractAddress = CARBON_NFT_ADDRESS[chainId ?? polygonAmoy.id]
    ?? CARBON_NFT_ADDRESS[polygonAmoy.id];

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

  const mint = (params: MintParams) => {
    if (!deployed) {
      console.warn('[useMintNFT] Contrato no deployed aún. Usando API REST como fallback.');
      return;
    }

    writeContract({
      address: contractAddress,
      abi: carbonNFTAbi,
      functionName: 'mintCarbonNFT',
      args: [
        params.toAddress,
        params.co2Grams,
        params.energySavedKWh,
        params.hoursDisconnected,
        params.certificationLevel,
        params.rarity,
        params.uri,
      ],
    });
  };

  return {
    mint,
    isPending,
    isConfirming,
    isSuccess,
    isError,
    error,
    txHash,
    isDeployed: deployed,
  };
}
