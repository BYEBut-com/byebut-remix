'use client';

/**
 * PurchaseModal
 *
 * Confirmation dialog for purchasing an NFT listing.
 * Shows NFT name, rarity, price, current eco_points balance, and
 * confirmation/cancel buttons.
 *
 * Requirements: 8.4 (ownership transfer on purchase), 8.5 (balance check),
 *               8.6 (atomic debit/credit), 8.7 (sold timestamp)
 */

import { useState } from 'react';
import { Leaf, ShoppingBag, AlertCircle, CheckCircle2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { RARITY_STYLES, NFT_TYPE_LABELS } from '@/lib/marketplace-client';
import type { MarketplaceNFT } from '@/lib/marketplace-client';

interface PurchaseModalProps {
  /** The NFT being purchased, or null when the modal is closed. */
  nft: MarketplaceNFT | null;
  /** Buyer's current eco_points balance. */
  balance: number;
  /** Called when the user confirms the purchase. */
  onConfirm: (nft: MarketplaceNFT) => Promise<void>;
  /** Called when the user cancels or closes the modal. */
  onClose: () => void;
}

export function PurchaseModal({ nft, balance, onConfirm, onClose }: PurchaseModalProps) {
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [succeeded, setSucceeded] = useState(false);

  const isOpen = nft !== null;
  const hasEnoughBalance = nft ? balance >= nft.price_eco_points : false;
  const remaining = nft ? balance - nft.price_eco_points : 0;

  const handleConfirm = async () => {
    if (!nft) return;
    setError(null);
    setIsPurchasing(true);

    try {
      await onConfirm(nft);
      setSucceeded(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo completar la compra. Probá de nuevo.'
      );
    } finally {
      setIsPurchasing(false);
    }
  };

  const handleClose = () => {
    // Reset internal state before delegating to parent
    setError(null);
    setSucceeded(false);
    setIsPurchasing(false);
    onClose();
  };

  if (!nft) return null;

  const rarityStyle = RARITY_STYLES[nft.rarity];
  const typeLabel = NFT_TYPE_LABELS[nft.nft_type];

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            Confirmar compra
          </DialogTitle>
          <DialogDescription>Revisá los detalles antes de completar tu compra.</DialogDescription>
        </DialogHeader>

        {/* NFT summary */}
        <div className="rounded-lg border bg-muted/40 p-4 space-y-3">
          {/* Name + rarity */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{nft.name}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{typeLabel}</p>
            </div>
            <span
              className={[
                'inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                rarityStyle.className,
              ].join(' ')}
            >
              {rarityStyle.label}
            </span>
          </div>

          {/* Price */}
          <div className="flex items-center justify-between border-t pt-3">
            <span className="text-sm text-muted-foreground">Precio</span>
            <span className="flex items-center gap-1 font-bold">
              <Leaf className="h-4 w-4 text-green-600" aria-hidden="true" />
              {nft.price_eco_points.toLocaleString()} puntos eco
            </span>
          </div>

          {/* Balance */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Tu balance</span>
            <span className="font-medium">{balance.toLocaleString()} pts</span>
          </div>

          {/* Remaining after purchase */}
          <div className="flex items-center justify-between border-t pt-3">
            <span className="text-sm text-muted-foreground">Balance después</span>
            <span
              className={[
                'font-bold',
                hasEnoughBalance ? 'text-green-600 dark:text-green-400' : 'text-destructive',
              ].join(' ')}
            >
              {remaining.toLocaleString()} pts
            </span>
          </div>
        </div>

        {/* Insufficient balance warning */}
        {!hasEnoughBalance && (
          <div
            className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Te faltan{' '}
              <strong>{(nft.price_eco_points - balance).toLocaleString()} puntos eco</strong> para
              completar esta compra.
            </span>
          </div>
        )}

        {/* API error */}
        {error && (
          <div
            className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Success */}
        {succeeded && (
          <div
            className="flex items-start gap-2 rounded-md border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-800 dark:border-green-700 dark:bg-green-900/30 dark:text-green-300"
            role="status"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              ¡Compra completa! <strong>{nft.name}</strong> se agregó a tu colección.
            </span>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <button
            type="button"
            onClick={handleClose}
            disabled={isPurchasing}
            className={[
              'inline-flex items-center justify-center rounded-md border px-4 py-2 text-sm font-medium transition-colors',
              'hover:bg-accent hover:text-accent-foreground',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              'disabled:cursor-not-allowed disabled:opacity-50',
            ].join(' ')}
          >
            {succeeded ? 'Cerrar' : 'Cancelar'}
          </button>

          {!succeeded && (
            <button
              type="button"
              onClick={handleConfirm}
              disabled={isPurchasing || !hasEnoughBalance}
              aria-busy={isPurchasing}
              className={[
                'inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-colors',
                'bg-primary text-primary-foreground hover:bg-primary/90',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                'disabled:cursor-not-allowed disabled:opacity-50',
              ].join(' ')}
            >
              {isPurchasing ? (
                <>
                  <span
                    className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                    aria-hidden="true"
                  />
                  Procesando…
                </>
              ) : (
                <>
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  Confirmar compra
                </>
              )}
            </button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
