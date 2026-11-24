'use client';

/**
 * ESGReportDocument — Documento PDF de Certificado de Impacto ESG
 *
 * Usa @react-pdf/renderer para generar PDFs desde React.
 * Se renderiza en el browser (sin servidor) con datos reales del usuario.
 *
 * Estructura:
 *  - Portada con logo y datos de la empresa
 *  - Resumen ejecutivo de métricas ESG
 *  - Tabla de Carbon Miners activos
 *  - Hash de verificación + timestamp
 */

import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Font,
  Svg,
  Circle,
  Rect,
  Line,
} from '@react-pdf/renderer';

// ─── Tipos ────────────────────────────────────────────────────────────────────

export interface ESGMinerData {
  tokenId: string;
  name: string;
  rarity: string | null;
  co2Kg: number;
  dailyYieldUSD: number | null;
  totalEarnedUSD: number | null;
  certificationLevel: string | null;
  status: string;
}

export interface ESGReportData {
  companyName: string;
  reportPeriod: string;
  generatedAt: string;
  totalCO2AvoidedKg: number;
  // null = no medido/disponible — el documento muestra "—", nunca un estimado
  // presentado como medición.
  totalEnergySavedKWh: number | null;
  equivalentTreesPlanted: number | null;
  totalMiners: number | null;
  totalYieldEarnedUSD: number | null;
  miners: ESGMinerData[];
  reportHash: string | null;
  verificationUrl: string;
  merkleProof?: string;
  certificateId?: string;
}

// ─── Paleta de colores ────────────────────────────────────────────────────────

const COLORS = {
  darkBg: '#0d1117',
  cardBg: '#161b22',
  border: '#21262d',
  green: '#00c896',
  greenLight: '#00ff88',
  purple: '#7b61ff',
  text: '#e2e8f0',
  textMuted: '#8b949e',
  white: '#ffffff',
  gold: '#fbbf24',
  red: '#f87171',
};

// ─── Estilos PDF ──────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  page: {
    backgroundColor: COLORS.darkBg,
    color: COLORS.text,
    padding: 0,
    fontFamily: 'Helvetica',
  },
  // ── Portada ──
  coverPage: {
    backgroundColor: COLORS.darkBg,
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 60,
  },
  coverBadge: {
    backgroundColor: COLORS.green,
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 24,
  },
  coverBadgeText: {
    color: COLORS.darkBg,
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 2,
  },
  coverTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: COLORS.white,
    textAlign: 'center',
    marginBottom: 8,
  },
  coverSubtitle: {
    fontSize: 16,
    color: COLORS.green,
    textAlign: 'center',
    marginBottom: 32,
  },
  coverDivider: {
    width: 60,
    height: 3,
    backgroundColor: COLORS.green,
    marginVertical: 24,
  },
  coverMeta: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginBottom: 4,
  },
  coverMetaValue: {
    fontSize: 13,
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 16,
  },
  // ── Layout general ──
  contentPage: {
    backgroundColor: COLORS.darkBg,
    padding: 40,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.green,
    marginBottom: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.green,
  },
  // ── Stats cards ──
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 32,
  },
  statCard: {
    flex: 1,
    minWidth: 110,
    backgroundColor: COLORS.cardBg,
    borderRadius: 8,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statLabel: {
    fontSize: 9,
    color: COLORS.textMuted,
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  statValue: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.green,
    marginBottom: 2,
  },
  statUnit: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  // ── Tabla de miners ──
  table: {
    marginBottom: 24,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: COLORS.cardBg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.green,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  tableRowAlt: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  thCell: {
    fontSize: 9,
    color: COLORS.green,
    fontWeight: 'bold',
    flex: 1,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tdCell: {
    fontSize: 10,
    color: COLORS.text,
    flex: 1,
  },
  tdCellMuted: {
    fontSize: 10,
    color: COLORS.textMuted,
    flex: 1,
  },
  // ── Rarity badge ──
  rarityBadge: {
    borderRadius: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  rarityText: {
    fontSize: 8,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
  // ── Footer / hash ──
  footer: {
    marginTop: 32,
    padding: 16,
    backgroundColor: COLORS.cardBg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  footerTitle: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  footerHash: {
    fontSize: 9,
    color: COLORS.green,
    fontFamily: 'Courier',
    marginBottom: 4,
  },
  footerUrl: {
    fontSize: 9,
    color: COLORS.textMuted,
  },
  // ── Equivalencias ambientales ──
  impactRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  impactCard: {
    flex: 1,
    backgroundColor: 'rgba(0, 200, 150, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(0, 200, 150, 0.2)',
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
  },
  impactEmoji: {
    fontSize: 24,
    marginBottom: 6,
  },
  impactValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.green,
    marginBottom: 2,
  },
  impactLabel: {
    fontSize: 9,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  pageNumber: {
    position: 'absolute',
    bottom: 24,
    right: 40,
    fontSize: 9,
    color: COLORS.textMuted,
  },
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getRarityColor(rarity: string): string {
  switch (rarity) {
    case 'Genesis':
      return '#fbbf24';
    case 'Premium':
      return '#a78bfa';
    case 'Standard':
      return '#60a5fa';
    default:
      return '#6ee7b7';
  }
}

function formatNumber(n: number, decimals = 2): string {
  return n.toLocaleString('es-UY', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

// ─── Componente principal ─────────────────────────────────────────────────────

export function ESGReportDocument({ data }: { data: ESGReportData }) {
  return (
    <Document
      title={`Certificado ESG — ${data.companyName}`}
      author="ByeBut Carbon Platform"
      subject="Impacto Ambiental Digital"
      keywords="ESG, CO2, carbono, bienestar digital, ByeBut"
      creator="ByeBut"
      producer="ByeBut Carbon NFT Platform"
    >
      {/* ── PORTADA ── */}
      <Page size="A4" style={styles.page}>
        <View style={styles.coverPage}>
          {/* Badge "CERTIFICADO OFICIAL" */}
          <View style={styles.coverBadge}>
            <Text style={styles.coverBadgeText}>CERTIFICADO OFICIAL</Text>
          </View>

          {/* Título */}
          <Text style={styles.coverTitle}>Reporte de{'\n'}Impacto ESG</Text>
          <Text style={styles.coverSubtitle}>Carbon Miners — ByeBut Digital Wellness</Text>

          {/* Divider */}
          <View style={styles.coverDivider} />

          {/* Datos de la empresa */}
          <Text style={styles.coverMeta}>ORGANIZACIÓN</Text>
          <Text style={styles.coverMetaValue}>{data.companyName}</Text>

          <Text style={styles.coverMeta}>PERÍODO</Text>
          <Text style={styles.coverMetaValue}>{data.reportPeriod}</Text>

          <Text style={styles.coverMeta}>EMITIDO</Text>
          <Text style={styles.coverMetaValue}>{data.generatedAt}</Text>

          {/* Métrica highlight */}
          <View style={{ ...styles.statCard, marginTop: 32, alignItems: 'center', minWidth: 200 }}>
            <Text style={styles.statLabel}>CO₂ Total Evitado</Text>
            <Text style={{ ...styles.statValue, fontSize: 36 }}>
              {formatNumber(data.totalCO2AvoidedKg)} kg
            </Text>
            <Text style={styles.statUnit}>Emisiones de CO₂ evitadas</Text>
          </View>
        </View>

        <Text
          style={styles.pageNumber}
          render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
          fixed
        />
      </Page>

      {/* ── MÉTRICAS PRINCIPALES ── */}
      <Page size="A4" style={[styles.page, styles.contentPage]}>
        <Text style={styles.sectionTitle}>📊 Métricas de Impacto Ambiental</Text>

        {/* Stats grid */}
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>CO₂ Evitado Total</Text>
            <Text style={styles.statValue}>{formatNumber(data.totalCO2AvoidedKg)}</Text>
            <Text style={styles.statUnit}>kg CO₂</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Energía Ahorrada</Text>
            <Text style={styles.statValue}>
              {data.totalEnergySavedKWh === null ? '—' : formatNumber(data.totalEnergySavedKWh)}
            </Text>
            <Text style={styles.statUnit}>kWh</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Registros en el ledger</Text>
            <Text style={styles.statValue}>
              {data.totalMiners === null ? '—' : data.totalMiners}
            </Text>
            <Text style={styles.statUnit}>eventos</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Yield Generado</Text>
            <Text style={styles.statValue}>
              {data.totalYieldEarnedUSD === null
                ? '—'
                : `$${formatNumber(data.totalYieldEarnedUSD)}`}
            </Text>
            <Text style={styles.statUnit}>USD acumulado</Text>
          </View>
        </View>

        {/* Equivalencias ambientales estimadas (derivadas del CO₂ certificado) */}
        <Text style={[styles.sectionTitle, { marginTop: 8 }]}>
          🌱 Equivalencias Estimadas
        </Text>
        <Text style={{ fontSize: 8, color: COLORS.textMuted, marginBottom: 6 }}>
          Valores de equivalencia calculados con factores estándar — no son mediciones directas.
        </Text>
        <View style={styles.impactRow}>
          <View style={styles.impactCard}>
            <Text style={styles.impactEmoji}>🌳</Text>
            <Text style={styles.impactValue}>
              {data.equivalentTreesPlanted === null
                ? '—'
                : Math.round(data.equivalentTreesPlanted)}
            </Text>
            <Text style={styles.impactLabel}>Árboles Equivalentes{'\n'}Plantados (est.)</Text>
          </View>
          <View style={styles.impactCard}>
            <Text style={styles.impactEmoji}>🚗</Text>
            <Text style={styles.impactValue}>{formatNumber(data.totalCO2AvoidedKg / 0.21, 0)}</Text>
            <Text style={styles.impactLabel}>Kilómetros en Auto{'\n'}Evitados (est.)</Text>
          </View>
          <View style={styles.impactCard}>
            <Text style={styles.impactEmoji}>💡</Text>
            <Text style={styles.impactValue}>
              {data.totalEnergySavedKWh === null
                ? '—'
                : formatNumber(data.totalEnergySavedKWh, 0)}
            </Text>
            <Text style={styles.impactLabel}>kWh de Energía{'\n'}Ahorrada (est.)</Text>
          </View>
        </View>

        <Text
          style={styles.pageNumber}
          render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
          fixed
        />
      </Page>

      {/* ── TABLA DE MINERS ── */}
      <Page size="A4" style={[styles.page, styles.contentPage]}>
        <Text style={styles.sectionTitle}>⛏️ Carbon Miners Activos</Text>

        <View style={styles.table}>
          {/* Header */}
          <View style={styles.tableHeader}>
            <Text style={[styles.thCell, { flex: 2 }]}>Nombre / Token ID</Text>
            <Text style={styles.thCell}>Rareza</Text>
            <Text style={styles.thCell}>CO₂ (kg)</Text>
            <Text style={styles.thCell}>Yield/día</Text>
            <Text style={styles.thCell}>Ganado</Text>
          </View>

          {/* Rows */}
          {data.miners.slice(0, 15).map((miner, idx) => (
            <View key={miner.tokenId} style={idx % 2 === 0 ? styles.tableRow : styles.tableRowAlt}>
              <View style={{ flex: 2 }}>
                <Text style={styles.tdCell}>{miner.name}</Text>
                <Text style={[styles.tdCellMuted, { fontSize: 8 }]}>#{miner.tokenId}</Text>
              </View>
              <View style={styles.rarityBadge}>
                <Text style={[styles.rarityText, { color: getRarityColor(miner.rarity ?? '')}]}>
                  {miner.rarity ?? '—'}
                </Text>
              </View>
              <Text style={styles.tdCell}>{formatNumber(miner.co2Kg)}</Text>
              <Text style={styles.tdCell}>
                {miner.dailyYieldUSD === null ? '—' : `$${formatNumber(miner.dailyYieldUSD, 4)}`}
              </Text>
              <Text style={[styles.tdCell, { color: COLORS.green }]}>
                {miner.totalEarnedUSD === null ? '—' : `$${formatNumber(miner.totalEarnedUSD)}`}
              </Text>
            </View>
          ))}
        </View>

        {/* Hash de verificación */}
        <View style={styles.footer}>
          <Text style={styles.footerTitle}>🔐 Verificación de Autenticidad</Text>
          {data.merkleProof ? (
            <>
              <Text style={styles.footerHash}>SHA-256: {data.reportHash}</Text>
              <Text style={[styles.footerHash, { fontSize: 8, marginTop: 2, color: COLORS.green }]}>
                Merkle Root / Proof: {data.merkleProof}
              </Text>
              <Text style={styles.footerUrl}>Verificar en: {data.verificationUrl}</Text>
              <Text
                style={[styles.footerUrl, { marginTop: 4, color: COLORS.textMuted }]}
              >
                Este certificado fue generado automáticamente por ByeBut Carbon Platform.{'\n'}
                El hash SHA-256 y Merkle Tree garantizan que el reporte no ha sido modificado desde
                su emisión.
              </Text>
            </>
          ) : (
            <Text style={[styles.footerUrl, { color: COLORS.textMuted }]}>
              Este certificado no incluye prueba de integridad (Merkle proof) — los datos
              mostrados son los registrados en el momento de la emisión y no son verificables
              de forma independiente.
            </Text>
          )}
        </View>

        <Text
          style={styles.pageNumber}
          render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
          fixed
        />
      </Page>
    </Document>
  );
}
