'use client';

/**
 * /web3-dev — Página de desarrollo y testing Web3
 *
 * Solo accesible en desarrollo (NODE_ENV === 'development').
 * El middleware bloquea esta ruta en producción.
 *
 * Funcionalidades:
 *  - Conectar wallet (MetaMask, WalletConnect, Coinbase)
 *  - Ver estado de conexión, chain, balance
 *  - Ver configuración de contratos (deployed vs placeholder)
 *  - Panel de debug con variables de entorno
 */

import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useAccount, useBalance, useChainId } from 'wagmi';
import {
  CARBON_NFT_ADDRESS,
  CARBON_MARKETPLACE_ADDRESS,
  isContractDeployed,
} from '@/lib/web3/contracts';
import { SUPPORTED_CHAIN_IDS, DEFAULT_CHAIN } from '@/lib/web3/wagmi.config';

export const dynamic = 'force-dynamic';

export default function Web3DevPage() {
  const { address, isConnected, isConnecting, connector } = useAccount();
  const chainId = useChainId();
  const { data: balance } = useBalance({ address });

  const nftAddress = CARBON_NFT_ADDRESS[chainId] ?? CARBON_NFT_ADDRESS[DEFAULT_CHAIN.id];
  const marketAddress =
    CARBON_MARKETPLACE_ADDRESS[chainId] ?? CARBON_MARKETPLACE_ADDRESS[DEFAULT_CHAIN.id];
  const nftDeployed = isContractDeployed(nftAddress);
  const marketDeployed = isContractDeployed(marketAddress);

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#0D1117',
        color: '#e6edf3',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        padding: '2rem',
      }}
    >
      {/* Header */}
      <div
        style={{
          maxWidth: '800px',
          margin: '0 auto',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            marginBottom: '0.5rem',
          }}
        >
          <span style={{ fontSize: '2rem' }}>🔗</span>
          <h1
            style={{
              fontSize: '1.75rem',
              fontWeight: 700,
              background: 'linear-gradient(135deg, #00c896, #7c3aed)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              margin: 0,
            }}
          >
            ByeBut Web3 Dev Playground
          </h1>
        </div>
        <p style={{ color: '#8b949e', marginBottom: '2rem', fontSize: '0.9rem' }}>
          Panel de desarrollo para testing de Carbon NFTs en Polygon. Solo visible en{' '}
          <code style={{ color: '#00c896' }}>development</code>.
        </p>

        {/* Wallet Connection */}
        <Section title="🦊 Conexión de Wallet">
          <div style={{ display: 'flex', justifyContent: 'center', padding: '1.5rem 0' }}>
            <ConnectButton showBalance={true} chainStatus="icon" accountStatus="full" />
          </div>
          {isConnecting && <StatusBadge color="#f0ad4e" text="Conectando..." />}
          {isConnected && (
            <div
              style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '1rem' }}
            >
              <InfoRow label="Address" value={address ?? 'N/A'} mono />
              <InfoRow label="Chain ID" value={String(chainId)} />
              <InfoRow label="Wallet" value={connector?.name ?? 'Desconocida'} />
              <InfoRow
                label="Balance"
                value={
                  balance
                    ? `${parseFloat(balance.formatted).toFixed(4)} ${balance.symbol}`
                    : 'Cargando...'
                }
              />
            </div>
          )}
          {!isConnected && !isConnecting && (
            <p style={{ color: '#8b949e', textAlign: 'center', fontSize: '0.85rem' }}>
              Haz clic en el botón para conectar tu wallet. Necesitas MetaMask u otra wallet
              compatible.
            </p>
          )}
        </Section>

        {/* Contratos */}
        <Section title="📜 Estado de Contratos">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <ContractStatus name="CarbonNFT" address={nftAddress} deployed={nftDeployed} />
            <ContractStatus
              name="CarbonMarketplace"
              address={marketAddress}
              deployed={marketDeployed}
            />
          </div>
          {!nftDeployed && !marketDeployed && (
            <div
              style={{
                marginTop: '1rem',
                padding: '0.75rem 1rem',
                backgroundColor: 'rgba(240, 173, 78, 0.1)',
                border: '1px solid rgba(240, 173, 78, 0.3)',
                borderRadius: '8px',
                fontSize: '0.85rem',
                color: '#f0ad4e',
              }}
            >
              ⚠️ No hay contratos desplegados. Los hooks Web3 funcionarán en modo mock. Para
              desplegar contratos necesitas configurar las variables de entorno con las addresses.
            </div>
          )}
        </Section>

        {/* Configuración */}
        <Section title="⚙️ Configuración Actual">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <InfoRow
              label="Web3 Habilitado"
              value={process.env.NEXT_PUBLIC_ENABLE_WEB3 === 'true' ? '✅ Sí' : '❌ No'}
            />
            <InfoRow
              label="WalletConnect Project ID"
              value={
                process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
                  ? '✅ Configurado'
                  : '⚠️ No configurado'
              }
            />
            <InfoRow
              label="Chain por defecto"
              value={`${DEFAULT_CHAIN.name} (ID: ${DEFAULT_CHAIN.id})`}
            />
            <InfoRow label="Chains soportadas" value={SUPPORTED_CHAIN_IDS.join(', ')} />
            <InfoRow label="Entorno" value={process.env.NODE_ENV ?? 'unknown'} />
          </div>
        </Section>

        {/* Próximos pasos */}
        <Section title="📚 Próximos Pasos">
          <ol
            style={{
              paddingLeft: '1.25rem',
              color: '#8b949e',
              lineHeight: 1.8,
              fontSize: '0.9rem',
            }}
          >
            <li>
              Instalar{' '}
              <a
                href="https://metamask.io"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#00c896' }}
              >
                MetaMask
              </a>{' '}
              en tu navegador
            </li>
            <li>
              Agregar la red <strong style={{ color: '#e6edf3' }}>Polygon Amoy Testnet</strong> a
              MetaMask
            </li>
            <li>
              Obtener MATIC gratis en{' '}
              <a
                href="https://faucet.polygon.technology/"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#00c896' }}
              >
                Polygon Faucet
              </a>
            </li>
            <li>Conectar tu wallet usando el botón de arriba</li>
            <li>¡Explorar y experimentar! 🚀</li>
          </ol>
        </Section>

        {/* Footer */}
        <p style={{ textAlign: 'center', color: '#484f58', fontSize: '0.8rem', marginTop: '2rem' }}>
          Esta página solo es visible en desarrollo. No se incluye en el build de producción.
        </p>
      </div>
    </div>
  );
}

// --- Componentes auxiliares ---

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        marginBottom: '1.5rem',
        padding: '1.25rem',
        backgroundColor: '#161b22',
        border: '1px solid #30363d',
        borderRadius: '12px',
      }}
    >
      <h2
        style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1rem', margin: '0 0 1rem 0' }}
      >
        {title}
      </h2>
      {children}
    </div>
  );
}

function InfoRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '0.5rem 0.75rem',
        backgroundColor: '#0d1117',
        borderRadius: '6px',
        fontSize: '0.85rem',
      }}
    >
      <span style={{ color: '#8b949e' }}>{label}</span>
      <span
        style={{
          color: '#e6edf3',
          fontFamily: mono ? 'monospace' : 'inherit',
          fontSize: mono ? '0.75rem' : '0.85rem',
          maxWidth: '50%',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {value}
      </span>
    </div>
  );
}

function StatusBadge({ color, text }: { color: string; text: string }) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.4rem',
        padding: '0.25rem 0.75rem',
        backgroundColor: `${color}15`,
        border: `1px solid ${color}40`,
        borderRadius: '999px',
        fontSize: '0.8rem',
        color,
      }}
    >
      <span
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          backgroundColor: color,
        }}
      />
      {text}
    </div>
  );
}

function ContractStatus({
  name,
  address,
  deployed,
}: {
  name: string;
  address: string;
  deployed: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '0.75rem 1rem',
        backgroundColor: '#0d1117',
        borderRadius: '8px',
        border: `1px solid ${deployed ? '#23863630' : '#30363d'}`,
      }}
    >
      <div>
        <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{name}</div>
        <div
          style={{
            fontFamily: 'monospace',
            fontSize: '0.7rem',
            color: '#8b949e',
            maxWidth: '300px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {address}
        </div>
      </div>
      <StatusBadge
        color={deployed ? '#238636' : '#f0ad4e'}
        text={deployed ? 'Deployed' : 'Placeholder'}
      />
    </div>
  );
}
