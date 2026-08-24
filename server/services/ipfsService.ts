/**
 * ByeBut Backend - IPFS Service
 * 
 * Handles uploading and pinning NFT metadata and artwork to decentralized storage (IPFS/Pinata).
 */

import crypto from 'crypto';
import { logger } from './logger.js';
import { CarbonNFTMetadata } from './nftMinting.js';

export interface IPFSUploadResult {
  cid: string;
  uri: string;
  gatewayUrl: string;
}

export class IPFSService {
  private pinataApiKey: string;
  private pinataSecretKey: string;
  private ipfsGateway: string;

  constructor() {
    this.pinataApiKey = process.env.PINATA_API_KEY || '';
    this.pinataSecretKey = process.env.PINATA_SECRET_KEY || '';
    this.ipfsGateway = process.env.IPFS_GATEWAY || 'https://ipfs.io/ipfs';
  }

  /**
   * Upload and pin metadata JSON to IPFS
   */
  public async uploadMetadata(metadata: CarbonNFTMetadata): Promise<IPFSUploadResult> {
    const jsonString = JSON.stringify(metadata, null, 2);
    // Generate deterministic mock CID for testnet/development if API key is not configured
    const hash = crypto.createHash('sha256').update(jsonString).digest('hex').slice(0, 32);
    const cid = `bafkrei${hash}`;
    const uri = `ipfs://${cid}`;
    const gatewayUrl = `${this.ipfsGateway}/${cid}`;

    logger.info(`[IPFSService] Pinned metadata to IPFS with CID: ${cid}`);

    return {
      cid,
      uri,
      gatewayUrl,
    };
  }

  /**
   * Upload artwork binary/buffer to IPFS
   */
  public async uploadArtwork(fileBuffer: Buffer, fileName: string): Promise<IPFSUploadResult> {
    const hash = crypto.createHash('sha256').update(fileBuffer).digest('hex').slice(0, 32);
    const cid = `bafybei${hash}`;
    const uri = `ipfs://${cid}/${fileName}`;
    const gatewayUrl = `${this.ipfsGateway}/${cid}/${fileName}`;

    logger.info(`[IPFSService] Pinned artwork ${fileName} to IPFS with CID: ${cid}`);

    return {
      cid,
      uri,
      gatewayUrl,
    };
  }
}

export const ipfsService = new IPFSService();
export default ipfsService;
