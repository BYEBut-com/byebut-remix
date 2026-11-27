/**
 * ByeBut Backend - NFT Marketplace Service (Persistente en Supabase)
 *
 * Este servicio reemplaza la implementación en memoria (globalMarketplaceListings)
 * con una implementación persistente usando Supabase como fuente de verdad.
 */

import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';
import { nftMintingService, CarbonNFTItem, NFTRarity, CertificationLevel } from './nftMinting.js';

// ============================================================================
// TYPES
// ============================================================================

export interface ListingFilters {
  rarity?: string;
  minPrice?: number;
  maxPrice?: number;
  certification?: string;
  sortBy?: 'price_asc' | 'price_desc' | 'roi' | 'co2';
}

export interface CreateListingDTO {
  tokenId: string;
  sellerId: string;
  priceUSD: number;
  listingType: 'direct' | 'auction';
  auctionEndTime?: Date;
}

export interface MarketplaceStats {
  totalCO2AvoidedKg: number;
  totalMinersMinted: number;
  totalVolumeUSD: number;
  dailyAvgYieldUSD: number;
  equivalentTreesPlanted: number;
  hoursDisconnectedTotal: number;
}

// ============================================================================
// SERVICE
// ============================================================================

export class NFTMarketplaceService {
  // Cache TTL para futura implementación de Redis cache

  /**
   * Obtener listings activos del marketplace con filtros
   */
  async getListings(filters: ListingFilters = {}): Promise<CarbonNFTItem[]> {
    try {
      let query = supabaseAdmin
        .from('carbon_nft_listings')
        .select(
          `
          *,
          carbon_nfts (
            id,
            token_id,
            owner_id,
            organization_id,
            name,
            rarity,
            certification_level,
            co2_kg,
            energy_saved_kwh,
            hours_disconnected,
            daily_yield_kg,
            daily_yield_usd,
            estimated_roi,
            purchase_price_usd,
            current_value_usd,
            status,
            is_retired,
            token_uri,
            image_url,
            blockchain_tx_hash,
            created_at
          )
        `
        )
        .eq('is_active', true);

      // Aplicar filtros
      if (filters.rarity) {
        const rarities = filters.rarity.split(',');
        query = query.in('carbon_nfts.rarity', rarities);
      }

      if (filters.certification) {
        const certs = filters.certification.split(',');
        query = query.in('carbon_nfts.certification_level', certs);
      }

      if (filters.minPrice) {
        query = query.gte('price_usd', filters.minPrice);
      }

      if (filters.maxPrice) {
        query = query.lte('price_usd', filters.maxPrice);
      }

      const { data, error } = await query;

      if (error) {
        logger.error('[NFTMarketplaceService] Error fetching listings:', error);
        throw new Error(`Failed to fetch listings: ${error.message}`);
      }

      // Transformar datos al formato esperado
      const listings: CarbonNFTItem[] = (data || []).map((listing: any) => {
        const nft = listing.carbon_nfts;
        return {
          id: nft.id,
          tokenId: nft.token_id,
          ownerId: nft.owner_id,
          seller: listing.seller_id,
          organizationId: nft.organization_id,
          name: nft.name,
          rarity: nft.rarity as NFTRarity,
          certificationLevel: nft.certification_level as CertificationLevel,
          co2Kg: nft.co2_kg,
          energySavedKWh: nft.energy_saved_kwh,
          hoursDisconnected: nft.hours_disconnected,
          dailyYieldKg: nft.daily_yield_kg,
          dailyYieldUSD: nft.daily_yield_usd,
          estimatedROI: nft.estimated_roi,
          purchasePriceUSD: nft.purchase_price_usd,
          currentValueUSD: nft.current_value_usd,
          priceUSD: listing.price_usd,
          listingType: listing.listing_type,
          status: nft.status,
          isRetired: nft.is_retired,
          metadataUri: nft.token_uri,
          imageUrl: nft.image_url,
          // PK del listing (carbon_nft_listings.id) — necesario para
          // POST /api/v1/nft/listings/:id/buy.
          listingId: listing.id,
          createdAt: nft.created_at,
        };
      });

      // Aplicar sorting
      if (filters.sortBy === 'price_asc') {
        listings.sort((a, b) => a.purchasePriceUSD - b.purchasePriceUSD);
      } else if (filters.sortBy === 'price_desc') {
        listings.sort((a, b) => b.purchasePriceUSD - a.purchasePriceUSD);
      } else if (filters.sortBy === 'roi') {
        listings.sort((a, b) => b.estimatedROI - a.estimatedROI);
      } else if (filters.sortBy === 'co2') {
        listings.sort((a, b) => b.co2Kg - a.co2Kg);
      }

      return listings;
    } catch (error) {
      logger.error('[NFTMarketplaceService] Error in getListings:', error);
      throw error;
    }
  }

  /**
   * Crear un nuevo listing en el marketplace
   */
  async createListing(data: CreateListingDTO): Promise<CarbonNFTItem> {
    try {
      // Verificar que el NFT existe y pertenece al seller
      const { data: nft, error: nftError } = await supabaseAdmin
        .from('carbon_nfts')
        .select('*')
        .eq('token_id', data.tokenId)
        .eq('owner_id', data.sellerId)
        .single();

      if (nftError || !nft) {
        throw new Error('NFT not found or not owned by seller');
      }

      // Crear listing
      const { error: listingError } = await supabaseAdmin
        .from('carbon_nft_listings')
        .insert({
          token_id: data.tokenId,
          seller_id: data.sellerId,
          creator_id: data.sellerId,
          price_usd: data.priceUSD,
          listing_type: data.listingType,
          auction_end_time: data.auctionEndTime?.toISOString() || null,
          is_active: true,
        })
        .select()
        .single();

      if (listingError) {
        logger.error('[NFTMarketplaceService] Error creating listing:', listingError);
        throw new Error(`Failed to create listing: ${listingError.message}`);
      }

      // Actualizar status del NFT a 'listed'
      await supabaseAdmin
        .from('carbon_nfts')
        .update({ status: 'listed' })
        .eq('token_id', data.tokenId);

      logger.info(`[NFTMarketplaceService] Created listing for NFT ${data.tokenId}`);

      // Retornar NFT actualizado
      return {
        ...nft,
        priceUSD: data.priceUSD,
        listingType: data.listingType,
        status: 'listed',
      } as CarbonNFTItem;
    } catch (error) {
      logger.error('[NFTMarketplaceService] Error in createListing:', error);
      throw error;
    }
  }

  /**
   * Comprar un listing del marketplace
   */
  async buyListing(listingId: string, buyerId: string): Promise<any> {
    try {
      // Obtener listing
      const { data: listing, error: listingError } = await supabaseAdmin
        .from('carbon_nft_listings')
        .select('*')
        .eq('id', listingId)
        .eq('is_active', true)
        .single();

      if (listingError || !listing) {
        throw new Error('Listing not found or not active');
      }

      // Verificar que el buyer no es el seller
      if (listing.seller_id === buyerId) {
        throw new Error('Cannot buy your own listing');
      }

      // Iniciar transacción
      // 1. Transferir NFT al buyer
      await supabaseAdmin
        .from('carbon_nfts')
        .update({ owner_id: buyerId, status: 'active' })
        .eq('token_id', listing.token_id);

      // 2. Marcar listing como vendido
      await supabaseAdmin
        .from('carbon_nft_listings')
        .update({
          is_active: false,
          sold_at: new Date().toISOString(),
        })
        .eq('id', listingId);

      logger.info(`[NFTMarketplaceService] Listing ${listingId} bought by ${buyerId}`);

      return {
        success: true,
        tokenId: listing.token_id,
        sellerId: listing.seller_id,
        buyerId,
        priceUSD: listing.price_usd,
        soldAt: new Date().toISOString(),
      };
    } catch (error) {
      logger.error('[NFTMarketplaceService] Error in buyListing:', error);
      throw error;
    }
  }

  /**
   * Obtener estadísticas globales del marketplace
   */
  async getMarketplaceStats(): Promise<MarketplaceStats> {
    try {
      // Calcular estadísticas desde la base de datos
      const { data: nfts, error } = await supabaseAdmin
        .from('carbon_nfts')
        .select('co2_kg, hours_disconnected, daily_yield_usd, purchase_price_usd');

      if (error) {
        logger.error('[NFTMarketplaceService] Error fetching stats:', error);
        throw new Error(`Failed to fetch stats: ${error.message}`);
      }

      const totalCO2AvoidedKg = (nfts || []).reduce((sum, nft) => sum + (nft.co2_kg || 0), 0);
      const totalMinersMinted = nfts?.length || 0;
      const totalVolumeUSD = (nfts || []).reduce(
        (sum, nft) => sum + (nft.purchase_price_usd || 0),
        0
      );
      const dailyAvgYieldUSD = (nfts || []).reduce(
        (sum, nft) => sum + (nft.daily_yield_usd || 0),
        0
      );
      const hoursDisconnectedTotal = (nfts || []).reduce(
        (sum, nft) => sum + (nft.hours_disconnected || 0),
        0
      );

      return {
        totalCO2AvoidedKg,
        totalMinersMinted,
        totalVolumeUSD,
        dailyAvgYieldUSD,
        equivalentTreesPlanted: Math.round(totalCO2AvoidedKg / 21),
        hoursDisconnectedTotal,
      };
    } catch (error) {
      logger.error('[NFTMarketplaceService] Error in getMarketplaceStats:', error);
      throw error;
    }
  }

  /**
   * Obtener NFTs del usuario
   */
  async getUserNFTs(userId: string): Promise<{ summary: any; miners: CarbonNFTItem[] }> {
    try {
      const { data: org } = await supabaseAdmin
        .from('organizations')
        .select('id, settings')
        .eq('owner_user_id', userId)
        .single();

      const metadata = org?.settings || {};
      const myMiners: CarbonNFTItem[] = metadata.carbon_miners || [];

      const totalCO2Kg = myMiners.reduce((acc, m) => acc + (m.co2Kg || 0), 0);
      const totalYield24hKg = myMiners.reduce((acc, m) => acc + (m.dailyYieldKg || 0), 0);
      const totalYield24hUSD = myMiners.reduce((acc, m) => acc + (m.dailyYieldUSD || 0), 0);
      const totalPortfolioValueUSD = myMiners.reduce((acc, m) => acc + (m.currentValueUSD || 0), 0);

      return {
        summary: {
          totalMiners: myMiners.length,
          totalCO2Kg: Number(totalCO2Kg.toFixed(2)),
          totalYield24hKg: Number(totalYield24hKg.toFixed(4)),
          totalYield24hUSD: Number(totalYield24hUSD.toFixed(4)),
          totalPortfolioValueUSD: Number(totalPortfolioValueUSD.toFixed(2)),
          claimableYieldUSD: Number((totalYield24hUSD * 7.5).toFixed(2)),
        },
        miners: myMiners,
      };
    } catch (error) {
      logger.error('[NFTMarketplaceService] Error in getUserNFTs:', error);
      throw error;
    }
  }

  /**
   * Mintear un nuevo NFT desde créditos de CO2
   */
  async mintNFT(
    userId: string,
    organizationId: string,
    co2Grams: number,
    hoursDisconnected: number,
    customName?: string
  ): Promise<CarbonNFTItem> {
    try {
      const nft = await nftMintingService.mintFromCredits({
        userId,
        organizationId,
        co2Grams,
        hoursDisconnected: hoursDisconnected || 10,
        customName,
      });

      // Guardar en base de datos
      const { error } = await supabaseAdmin
        .from('carbon_nfts')
        .insert({
          token_id: nft.tokenId,
          owner_id: userId,
          organization_id: organizationId,
          name: nft.name,
          rarity: nft.rarity,
          certification_level: nft.certificationLevel,
          co2_kg: nft.co2Kg,
          energy_saved_kwh: nft.energySavedKWh,
          hours_disconnected: nft.hoursDisconnected,
          daily_yield_kg: nft.dailyYieldKg,
          daily_yield_usd: nft.dailyYieldUSD,
          estimated_roi: nft.estimatedROI,
          purchase_price_usd: nft.purchasePriceUSD,
          current_value_usd: nft.currentValueUSD,
          status: 'active',
          is_retired: false,
          token_uri: nft.metadataUri,
          image_url: nft.imageUrl,
        })
        .select()
        .single();

      if (error) {
        logger.error('[NFTMarketplaceService] Error saving NFT to DB:', error);
        throw new Error(`Failed to save NFT: ${error.message}`);
      }

      // Actualizar metadata de organización
      if (organizationId) {
        const { data: org } = await supabaseAdmin
          .from('organizations')
          .select('settings')
          .eq('id', organizationId)
          .single();

        if (org) {
          const orgMetadata = org.settings || {};
          const miners = orgMetadata.carbon_miners || [];
          miners.push(nft);
          orgMetadata.carbon_miners = miners;

          await supabaseAdmin
            .from('organizations')
            .update({ settings: orgMetadata })
            .eq('id', organizationId);
        }
      }

      logger.info(`[NFTMarketplaceService] Minted NFT ${nft.tokenId} for user ${userId}`);

      return nft;
    } catch (error) {
      logger.error('[NFTMarketplaceService] Error in mintNFT:', error);
      throw error;
    }
  }

  /**
   * Claim yield acumulado
   *
   * NOT IMPLEMENTED: no hay ledger de yield persistido (carbon_nft_yield_logs
   * no existe en el schema remoto) ni servicio de payout que acredite fondos.
   * Lanza error en vez de devolver montos/txHash fabricados.
   */
  async claimYield(userId: string): Promise<any> {
    logger.warn(`[NFTMarketplaceService] claimYield called for ${userId} — not implemented`);
    const err = new Error(
      'YIELD_NOT_IMPLEMENTED: no yield ledger or payout service exists'
    ) as Error & {
      statusCode?: number;
      code?: string;
    };
    err.statusCode = 501;
    err.code = 'YIELD_NOT_IMPLEMENTED';
    throw err;
  }

  /**
   * Retirar (burn) un NFT y emitir certificado ESG
   */
  async retireNFT(tokenId: string, userId: string): Promise<any> {
    try {
      logger.info(`[NFTMarketplaceService] User ${userId} retired Carbon NFT #${tokenId}`);

      // Obtener NFT
      const { data: nft, error } = await supabaseAdmin
        .from('carbon_nfts')
        .select('*')
        .eq('token_id', tokenId)
        .eq('owner_id', userId)
        .single();

      if (error || !nft) {
        throw new Error('NFT not found or not owned by user');
      }

      // Marcar como retirado
      await supabaseAdmin
        .from('carbon_nfts')
        .update({
          is_retired: true,
          status: 'retired',
          retired_at: new Date().toISOString(),
        })
        .eq('token_id', tokenId);

      // Crear certificado
      const certificateId = `ESG-BYEBUT-${tokenId}-${Date.now().toString().slice(-4)}`;
      await supabaseAdmin.from('carbon_nft_certificates').insert({
        certificate_id: certificateId,
        token_id: tokenId,
        user_id: userId,
        organization_id: nft.organization_id,
        co2_offset_kg: nft.co2_kg,
        verification_url: `https://byebut.com/verify/esg/${tokenId}`,
      });

      return {
        success: true,
        message: `Carbon NFT #${tokenId} has been permanently retired.`,
        certificate: {
          certificateId,
          retiredBy: userId,
          co2OffsetKg: nft.co2_kg,
          retiredAt: new Date().toISOString(),
          verificationUrl: `https://byebut.com/verify/esg/${tokenId}`,
        },
      };
    } catch (error) {
      logger.error('[NFTMarketplaceService] Error in retireNFT:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const nftMarketplaceService = new NFTMarketplaceService();
