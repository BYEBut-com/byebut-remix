'use client';

/**
 * WalletConnectButton — Botón de conexión de wallet con diseño ByeBut
 *
 * Usa el ConnectButton de RainbowKit con estilos custom glassmorphism.
 * Muestra:
 *  - Estado desconectado: botón "Conectar Wallet" con gradiente verde
 *  - Estado conectado: chip con address truncada + balance MATIC + dropdown
 *  - Estado red incorrecta: aviso de "Red no soportada"
 */

import { ConnectButton } from '@rainbow-me/rainbowkit';
import { Wallet, ChevronDown, AlertTriangle } from 'lucide-react';

interface WalletConnectButtonProps {
  /** Si true, muestra versión compacta (solo ícono + address) */
  compact?: boolean;
}

export function WalletConnectButton({ compact = false }: WalletConnectButtonProps) {
  return (
    <ConnectButton.Custom>
      {({
        account,
        chain,
        openAccountModal,
        openChainModal,
        openConnectModal,
        authenticationStatus,
        mounted,
      }) => {
        const ready = mounted && authenticationStatus !== 'loading';
        const connected =
          ready &&
          account &&
          chain &&
          (!authenticationStatus || authenticationStatus === 'authenticated');

        if (!ready) return <div style={{ opacity: 0, pointerEvents: 'none' }} aria-hidden />;

        // Red no soportada
        if (connected && chain.unsupported) {
          return (
            <button
              onClick={openChainModal}
              className="wallet-btn wallet-btn--error"
              type="button"
              id="wallet-wrong-network-btn"
            >
              <AlertTriangle size={16} />
              <span>Red no soportada</span>
            </button>
          );
        }

        // Desconectado
        if (!connected) {
          return (
            <button
              onClick={openConnectModal}
              type="button"
              className="wallet-btn wallet-btn--connect"
              id="wallet-connect-btn"
            >
              <Wallet size={18} />
              {!compact && <span>Conectar Wallet</span>}
            </button>
          );
        }

        // Conectado
        return (
          <div className="wallet-connected">
            {/* Chain badge */}
            <button
              onClick={openChainModal}
              className="wallet-chain-badge"
              type="button"
              id="wallet-chain-btn"
            >
              {chain.hasIcon && chain.iconUrl && (
                <img
                  alt={chain.name ?? 'Chain icon'}
                  src={chain.iconUrl}
                  width={16}
                  height={16}
                  style={{ borderRadius: '50%' }}
                />
              )}
              {!compact && <span>{chain.name}</span>}
            </button>

            {/* Account info */}
            <button
              onClick={openAccountModal}
              className="wallet-account-btn"
              type="button"
              id="wallet-account-btn"
            >
              {account.ensAvatar ? (
                <img
                  src={account.ensAvatar}
                  alt="ENS Avatar"
                  width={20}
                  height={20}
                  style={{ borderRadius: '50%' }}
                />
              ) : (
                <div className="wallet-avatar" />
              )}
              <span className="wallet-address">
                {account.ensName ?? account.displayName}
              </span>
              {account.displayBalance && !compact && (
                <span className="wallet-balance">{account.displayBalance}</span>
              )}
              <ChevronDown size={14} />
            </button>
          </div>
        );
      }}
    </ConnectButton.Custom>
  );
}

// ─── Estilos inline (scoped, sin Tailwind) ────────────────────────────────────
// Los estilos se agregan via globals.css en el proyecto

export const walletStyles = `
  .wallet-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    border-radius: 12px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s ease;
    border: none;
    outline: none;
    white-space: nowrap;
  }

  .wallet-btn--connect {
    background: linear-gradient(135deg, #00c896 0%, #00ff88 100%);
    color: #0d1117;
    box-shadow: 0 0 20px rgba(0, 200, 150, 0.3);
  }

  .wallet-btn--connect:hover {
    transform: translateY(-1px);
    box-shadow: 0 0 30px rgba(0, 200, 150, 0.5);
  }

  .wallet-btn--error {
    background: rgba(239, 68, 68, 0.15);
    color: #f87171;
    border: 1px solid rgba(239, 68, 68, 0.3);
  }

  .wallet-connected {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .wallet-chain-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: #e2e8f0;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.2s;
  }

  .wallet-chain-badge:hover {
    background: rgba(255, 255, 255, 0.14);
  }

  .wallet-account-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    border-radius: 10px;
    background: rgba(0, 200, 150, 0.1);
    border: 1px solid rgba(0, 200, 150, 0.25);
    color: #e2e8f0;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .wallet-account-btn:hover {
    background: rgba(0, 200, 150, 0.18);
    border-color: rgba(0, 200, 150, 0.4);
  }

  .wallet-avatar {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: linear-gradient(135deg, #00c896, #7b61ff);
  }

  .wallet-address {
    font-family: 'JetBrains Mono', 'Courier New', monospace;
    font-size: 12px;
    color: #00c896;
  }

  .wallet-balance {
    font-size: 12px;
    color: #94a3b8;
    padding-left: 4px;
    border-left: 1px solid rgba(255, 255, 255, 0.1);
  }
`;
