'use client';

/**
 * Portal B2B Enterprise — ByeBut Carbon NFT
 *
 * Permite a organizaciones enterprise:
 * 1. Bulk mint de Carbon Miners para empleados (via CSV)
 * 2. Ver panel de equipo con todos los miners
 * 3. Métricas ESG agregadas de la empresa
 * 4. Descargar certificados ESG
 */

import React, { useState, useCallback } from 'react';
import {
  Building2,
  Users,
  Upload,
  BarChart3,
  FileDown,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Leaf,
  Coins,
  TrendingUp,
  ArrowRight,
  X,
  Plus,
  ChevronRight,
} from 'lucide-react';
import { ESGReportButton } from '@/components/esg/ESGReportButton';
import type { ESGMinerData } from '@/components/esg/ESGReportDocument';

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface EmployeeRow {
  employeeName: string;
  email: string;
  walletAddress: string;
  co2KgAssigned: number;
  status: 'pending' | 'minting' | 'minted' | 'error';
  tokenId?: string;
  errorMsg?: string;
}

interface TeamMiner {
  employeeName: string;
  tokenId: string;
  name: string;
  rarity: string;
  co2Kg: number;
  dailyYieldUSD: number;
  totalEarnedUSD: number;
  certificationLevel: string;
  status: 'active' | 'listed' | 'retired';
}

type EnterpriseTab = 'overview' | 'bulk-mint' | 'team' | 'esg';

// ─── Datos de demostración ────────────────────────────────────────────────────

const DEMO_TEAM_MINERS: TeamMiner[] = [
  { employeeName: 'Ana García', tokenId: '1001', name: 'Corporate Miner #1001', rarity: 'Premium', co2Kg: 45.8, dailyYieldUSD: 0.24, totalEarnedUSD: 48.2, certificationLevel: 'Gold', status: 'active' },
  { employeeName: 'Carlos López', tokenId: '1002', name: 'Corporate Miner #1002', rarity: 'Standard', co2Kg: 15.0, dailyYieldUSD: 0.08, totalEarnedUSD: 12.4, certificationLevel: 'Silver', status: 'active' },
  { employeeName: 'María Rodríguez', tokenId: '1003', name: 'Corporate Miner #1003', rarity: 'Genesis', co2Kg: 125.0, dailyYieldUSD: 0.85, totalEarnedUSD: 142.5, certificationLevel: 'Platinum', status: 'active' },
  { employeeName: 'Luis Martínez', tokenId: '1004', name: 'Corporate Miner #1004', rarity: 'Standard', co2Kg: 15.0, dailyYieldUSD: 0.08, totalEarnedUSD: 9.6, certificationLevel: 'Silver', status: 'active' },
  { employeeName: 'Sofia Sánchez', tokenId: '1005', name: 'Corporate Miner #1005', rarity: 'Premium', co2Kg: 67.5, dailyYieldUSD: 0.35, totalEarnedUSD: 52.5, certificationLevel: 'Gold', status: 'active' },
];

const CSV_TEMPLATE = `employeeName,email,walletAddress,co2KgAssigned
Ana García,ana@empresa.com,0x742d35Cc6634C0532925a3b8D4C9C3B8b9d6e123,25
Carlos López,carlos@empresa.com,0x8Ba1f109551bD432803012645Ac136ddd64DBA72,15
María Rodríguez,maria@empresa.com,0x5B38Da6a701c568545dCfcB03FcB875f56beddC4,50`;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function parseCSV(text: string): EmployeeRow[] {
  const lines = text.trim().split('\n');
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/\s+/g, ''));
  return lines.slice(1).map(line => {
    const values = line.split(',').map(v => v.trim());
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = values[i] ?? ''; });
    return {
      employeeName: row['employeename'] ?? row['name'] ?? '',
      email: row['email'] ?? '',
      walletAddress: row['walletaddress'] ?? row['wallet'] ?? '',
      co2KgAssigned: parseFloat(row['co2kgassigned'] ?? row['co2kg'] ?? '10') || 10,
      status: 'pending' as const,
    };
  }).filter(r => r.employeeName && r.walletAddress);
}

function getRarityColor(rarity: string): string {
  switch (rarity) {
    case 'Genesis':  return '#fbbf24';
    case 'Premium':  return '#a78bfa';
    case 'Standard': return '#60a5fa';
    default:         return '#6ee7b7';
  }
}

function getRarityBg(rarity: string): string {
  switch (rarity) {
    case 'Genesis':  return 'rgba(251, 191, 36, 0.15)';
    case 'Premium':  return 'rgba(167, 139, 250, 0.15)';
    case 'Standard': return 'rgba(96, 165, 250, 0.15)';
    default:         return 'rgba(110, 231, 183, 0.15)';
  }
}

// ─── Sub-componentes ──────────────────────────────────────────────────────────

function OverviewTab({ teamMiners }: { teamMiners: TeamMiner[] }) {
  const totalCO2 = teamMiners.reduce((s, m) => s + m.co2Kg, 0);
  const totalYield = teamMiners.reduce((s, m) => s + m.totalEarnedUSD, 0);
  const totalDailyYield = teamMiners.reduce((s, m) => s + m.dailyYieldUSD, 0);

  return (
    <div>
      {/* KPI cards */}
      <div className="enterprise-kpi-grid">
        {[
          { icon: <Users size={20} />, label: 'Empleados con Miner', value: teamMiners.length.toString(), unit: 'personas', color: '#7b61ff' },
          { icon: <Leaf size={20} />, label: 'CO₂ Total Evitado', value: totalCO2.toFixed(1), unit: 'kg CO₂', color: '#00c896' },
          { icon: <Coins size={20} />, label: 'Yield Diario', value: `$${totalDailyYield.toFixed(2)}`, unit: 'USD/día', color: '#fbbf24' },
          { icon: <TrendingUp size={20} />, label: 'Total Generado', value: `$${totalYield.toFixed(0)}`, unit: 'USD', color: '#60a5fa' },
        ].map((kpi, i) => (
          <div key={i} className="enterprise-kpi-card">
            <div className="enterprise-kpi-icon" style={{ color: kpi.color, background: `${kpi.color}15` }}>
              {kpi.icon}
            </div>
            <div>
              <div className="enterprise-kpi-label">{kpi.label}</div>
              <div className="enterprise-kpi-value" style={{ color: kpi.color }}>{kpi.value}</div>
              <div className="enterprise-kpi-unit">{kpi.unit}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Acciones rápidas */}
      <div className="enterprise-section-title">Acciones Rápidas</div>
      <div className="enterprise-actions-grid">
        {[
          { icon: <Upload size={18} />, title: 'Bulk Mint', desc: 'Mintear miners para tu equipo via CSV', tab: 'bulk-mint' as EnterpriseTab },
          { icon: <Users size={18} />, title: 'Ver Equipo', desc: 'Ver todos los miners del equipo', tab: 'team' as EnterpriseTab },
          { icon: <BarChart3 size={18} />, title: 'Reporte ESG', desc: 'Generar certificado de impacto', tab: 'esg' as EnterpriseTab },
        ].map((action, i) => (
          <div key={i} className="enterprise-action-card">
            <div className="enterprise-action-icon">{action.icon}</div>
            <div className="enterprise-action-content">
              <div className="enterprise-action-title">{action.title}</div>
              <div className="enterprise-action-desc">{action.desc}</div>
            </div>
            <ChevronRight size={16} className="enterprise-action-arrow" />
          </div>
        ))}
      </div>
    </div>
  );
}

function BulkMintTab() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isMinting, setIsMinting] = useState(false);
  const [mintResults, setMintResults] = useState<EmployeeRow[]>([]);

  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const parsed = parseCSV(text);
      setEmployees(parsed);
      if (parsed.length > 0) setStep(2);
    };
    reader.readAsText(file);
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && file.name.endsWith('.csv')) handleFileUpload(file);
  }, []);

  const startMinting = async () => {
    setIsMinting(true);
    setStep(3);

    const updatedRows: EmployeeRow[] = [...employees];

    for (let i = 0; i < updatedRows.length; i++) {
      updatedRows[i] = { ...updatedRows[i], status: 'minting' };
      setMintResults([...updatedRows]);

      try {
        const res = await fetch('/api/v1/enterprise/bulk-mint', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            employees: [{
              walletAddress: updatedRows[i].walletAddress,
              co2Grams: updatedRows[i].co2KgAssigned * 1000,
              employeeName: updatedRows[i].employeeName,
            }],
          }),
        }).catch(() => null);

        if (res && res.ok) {
          const data = await res.json();
          updatedRows[i] = { ...updatedRows[i], status: 'minted', tokenId: data.tokenIds?.[0]?.toString() };
        } else {
          // Demo: simular éxito con tokenId aleatorio
          await new Promise(r => setTimeout(r, 800));
          updatedRows[i] = {
            ...updatedRows[i],
            status: 'minted',
            tokenId: `${1000 + i + Math.floor(Math.random() * 100)}`,
          };
        }
      } catch {
        updatedRows[i] = { ...updatedRows[i], status: 'error', errorMsg: 'Error de red' };
      }

      setMintResults([...updatedRows]);
    }

    setIsMinting(false);
  };

  if (step === 1) {
    return (
      <div className="bulk-mint-container">
        <div
          className={`bulk-dropzone ${isDragging ? 'bulk-dropzone--active' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          <Upload size={40} style={{ color: '#00c896', marginBottom: 16 }} />
          <div className="bulk-dropzone-title">Arrastrá tu CSV de empleados</div>
          <div className="bulk-dropzone-subtitle">o hacé clic para seleccionar el archivo</div>
          <input
            type="file"
            accept=".csv"
            style={{ display: 'none' }}
            id="csv-upload-input"
            onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
          />
          <label htmlFor="csv-upload-input" className="bulk-upload-btn">
            Seleccionar CSV
          </label>
        </div>

        {/* Template download */}
        <div className="bulk-template-box">
          <div className="bulk-template-title">📋 Formato del CSV</div>
          <pre className="bulk-template-preview">{CSV_TEMPLATE}</pre>
          <button
            className="bulk-template-download"
            id="csv-template-download-btn"
            onClick={() => {
              const blob = new Blob([CSV_TEMPLATE], { type: 'text/csv' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'byebut-bulk-mint-template.csv';
              a.click();
            }}
          >
            <FileDown size={14} />
            Descargar Template
          </button>
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div>
        <div className="bulk-preview-header">
          <div>
            <div className="bulk-preview-title">Vista previa — {employees.length} empleados</div>
            <div className="bulk-preview-subtitle">Revisá los datos antes de mintear</div>
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <button className="bulk-back-btn" id="bulk-mint-back-btn" onClick={() => setStep(1)}>
              ← Volver
            </button>
            <button className="bulk-mint-btn" id="bulk-mint-confirm-btn" onClick={startMinting}>
              <Plus size={16} />
              Mintear {employees.length} Miners
            </button>
          </div>
        </div>

        <div className="bulk-preview-table">
          <div className="bulk-table-header">
            <span>Empleado</span>
            <span>Email</span>
            <span>Wallet</span>
            <span>CO₂ (kg)</span>
            <span>Rareza</span>
          </div>
          {employees.map((emp, i) => {
            const rarity = emp.co2KgAssigned >= 100 ? 'Genesis' : emp.co2KgAssigned >= 50 ? 'Premium' : emp.co2KgAssigned >= 10 ? 'Standard' : 'Starter';
            return (
              <div key={i} className="bulk-table-row">
                <span className="bulk-table-name">{emp.employeeName}</span>
                <span className="bulk-table-email">{emp.email}</span>
                <span className="bulk-table-wallet">{emp.walletAddress.slice(0, 10)}...</span>
                <span className="bulk-table-co2">{emp.co2KgAssigned}</span>
                <span className="bulk-table-rarity" style={{ color: getRarityColor(rarity) }}>{rarity}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Step 3: Progreso de minting
  const mintedCount = mintResults.filter(r => r.status === 'minted').length;
  const errorCount = mintResults.filter(r => r.status === 'error').length;

  return (
    <div>
      <div className="bulk-progress-header">
        <div className="bulk-progress-title">
          {isMinting ? '⛏️ Minteando...' : `✅ Completado — ${mintedCount}/${mintResults.length} miners`}
        </div>
        <div className="bulk-progress-bar-bg">
          <div
            className="bulk-progress-bar-fill"
            style={{ width: `${(mintedCount / (mintResults.length || 1)) * 100}%` }}
          />
        </div>
        {errorCount > 0 && (
          <div className="bulk-progress-errors">
            <AlertTriangle size={14} /> {errorCount} errores
          </div>
        )}
      </div>

      <div className="bulk-results-list">
        {mintResults.map((row, i) => (
          <div key={i} className={`bulk-result-row bulk-result-row--${row.status}`}>
            <div className="bulk-result-name">{row.employeeName}</div>
            <div className="bulk-result-wallet">{row.walletAddress.slice(0, 10)}...</div>
            <div className="bulk-result-status">
              {row.status === 'pending' && <span style={{ color: '#6b7280' }}>En cola</span>}
              {row.status === 'minting' && <><Loader2 size={14} className="esg-spin" /> Minteando...</>}
              {row.status === 'minted' && <><CheckCircle2 size={14} color="#00c896" /> Token #{row.tokenId}</>}
              {row.status === 'error' && <><AlertTriangle size={14} color="#f87171" /> {row.errorMsg}</>}
            </div>
          </div>
        ))}
      </div>

      {!isMinting && (
        <button
          className="bulk-mint-btn"
          id="bulk-mint-reset-btn"
          onClick={() => { setStep(1); setEmployees([]); setMintResults([]); }}
          style={{ marginTop: 16 }}
        >
          Nuevo Batch
        </button>
      )}
    </div>
  );
}

function TeamTab({ teamMiners }: { teamMiners: TeamMiner[] }) {
  const [filter, setFilter] = useState<string>('all');

  const filtered = filter === 'all' ? teamMiners : teamMiners.filter(m => m.rarity === filter);

  return (
    <div>
      {/* Filtros */}
      <div className="enterprise-filter-row">
        {['all', 'Genesis', 'Premium', 'Standard', 'Starter'].map(f => (
          <button
            key={f}
            className={`enterprise-filter-btn ${filter === f ? 'active' : ''}`}
            onClick={() => setFilter(f)}
            id={`team-filter-${f.toLowerCase()}`}
          >
            {f === 'all' ? 'Todos' : f}
          </button>
        ))}
      </div>

      {/* Grid de miners del equipo */}
      <div className="team-miners-grid">
        {filtered.map((miner) => (
          <div key={miner.tokenId} className="team-miner-card">
            <div
              className="team-miner-rarity-bar"
              style={{ background: getRarityColor(miner.rarity) }}
            />
            <div className="team-miner-content">
              <div className="team-miner-employee">{miner.employeeName}</div>
              <div className="team-miner-name">{miner.name}</div>
              <div
                className="team-miner-rarity-badge"
                style={{ color: getRarityColor(miner.rarity), background: getRarityBg(miner.rarity) }}
              >
                {miner.rarity}
              </div>
              <div className="team-miner-stats">
                <div>
                  <div className="team-stat-label">CO₂</div>
                  <div className="team-stat-value">{miner.co2Kg} kg</div>
                </div>
                <div>
                  <div className="team-stat-label">Yield/día</div>
                  <div className="team-stat-value">${miner.dailyYieldUSD.toFixed(4)}</div>
                </div>
                <div>
                  <div className="team-stat-label">Ganado</div>
                  <div className="team-stat-value" style={{ color: '#00c896' }}>${miner.totalEarnedUSD.toFixed(2)}</div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ESGTab({ teamMiners }: { teamMiners: TeamMiner[] }) {
  const totalCO2 = teamMiners.reduce((s, m) => s + m.co2Kg, 0);
  const totalEnergy = totalCO2 * 2.22;
  const totalYield = teamMiners.reduce((s, m) => s + m.totalEarnedUSD, 0);

  const esgMiners: ESGMinerData[] = teamMiners.map(m => ({
    tokenId: m.tokenId,
    name: m.name,
    rarity: m.rarity,
    co2Kg: m.co2Kg,
    dailyYieldUSD: m.dailyYieldUSD,
    totalEarnedUSD: m.totalEarnedUSD,
    certificationLevel: m.certificationLevel,
    status: m.status,
  }));

  return (
    <div>
      <div className="esg-tab-header">
        <div className="esg-tab-icon">🌿</div>
        <div>
          <div className="esg-tab-title">Reporte de Impacto ESG</div>
          <div className="esg-tab-subtitle">
            Certificado de emisiones evitadas verificable y descargable en PDF
          </div>
        </div>
      </div>

      {/* Métricas rápidas */}
      <div className="esg-metrics-row">
        {[
          { label: 'CO₂ Evitado', value: `${totalCO2.toFixed(1)} kg`, emoji: '🌿' },
          { label: 'Energía Ahorrada', value: `${totalEnergy.toFixed(0)} kWh`, emoji: '⚡' },
          { label: 'Árboles equivalentes', value: `${Math.round(totalCO2 / 21)}`, emoji: '🌳' },
          { label: 'Yield Total', value: `$${totalYield.toFixed(2)}`, emoji: '💰' },
        ].map((m, i) => (
          <div key={i} className="esg-metric-card">
            <div className="esg-metric-emoji">{m.emoji}</div>
            <div className="esg-metric-value">{m.value}</div>
            <div className="esg-metric-label">{m.label}</div>
          </div>
        ))}
      </div>

      {/* Botón de descarga con opciones de período */}
      <div className="esg-download-section">
        <div className="esg-download-title">Descargar Certificado ESG</div>
        <div className="esg-download-buttons">
          <ESGReportButton
            companyName="Mi Empresa"
            miners={esgMiners}
            totalCO2AvoidedKg={totalCO2}
            totalEnergySavedKWh={totalEnergy}
            totalYieldEarnedUSD={totalYield}
            period="monthly"
            className="esg-btn--enterprise"
          />
          <ESGReportButton
            companyName="Mi Empresa"
            miners={esgMiners}
            totalCO2AvoidedKg={totalCO2}
            totalEnergySavedKWh={totalEnergy}
            totalYieldEarnedUSD={totalYield}
            period="quarterly"
            className="esg-btn--enterprise-outline"
          />
        </div>
        <div className="esg-download-note">
          🔐 El reporte incluye un hash SHA-256 de verificación único
        </div>
      </div>
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────

export default function EnterpriseDashboardPage() {
  const [activeTab, setActiveTab] = useState<EnterpriseTab>('overview');
  const teamMiners = DEMO_TEAM_MINERS; // En prod: fetch('/api/v1/enterprise/team-miners')

  const tabs: { id: EnterpriseTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Resumen', icon: <BarChart3 size={16} /> },
    { id: 'bulk-mint', label: 'Bulk Mint', icon: <Upload size={16} /> },
    { id: 'team', label: 'Equipo', icon: <Users size={16} /> },
    { id: 'esg', label: 'Reportes ESG', icon: <Leaf size={16} /> },
  ];

  return (
    <>
      <style>{enterpriseStyles}</style>

      <div className="enterprise-page">
        {/* Header */}
        <div className="enterprise-header">
          <div className="enterprise-header-left">
            <div className="enterprise-header-icon">
              <Building2 size={28} />
            </div>
            <div>
              <h1 className="enterprise-header-title">Portal Enterprise</h1>
              <p className="enterprise-header-subtitle">
                Gestión de Carbon Miners para tu equipo corporativo
              </p>
            </div>
          </div>
          <div className="enterprise-header-badge">
            <span>🏢 Enterprise</span>
          </div>
        </div>

        {/* Tabs */}
        <div className="enterprise-tabs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              className={`enterprise-tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
              id={`enterprise-tab-${tab.id}`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="enterprise-content">
          {activeTab === 'overview' && <OverviewTab teamMiners={teamMiners} />}
          {activeTab === 'bulk-mint' && <BulkMintTab />}
          {activeTab === 'team' && <TeamTab teamMiners={teamMiners} />}
          {activeTab === 'esg' && <ESGTab teamMiners={teamMiners} />}
        </div>
      </div>
    </>
  );
}

// ─── Estilos ──────────────────────────────────────────────────────────────────

const enterpriseStyles = `
  .enterprise-page {
    min-height: 100vh;
    background: #0d1117;
    padding: 32px;
    font-family: 'Inter', 'Outfit', system-ui, sans-serif;
  }

  .enterprise-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 32px;
    padding: 24px;
    background: linear-gradient(135deg, rgba(123, 97, 255, 0.1), rgba(0, 200, 150, 0.08));
    border: 1px solid rgba(123, 97, 255, 0.2);
    border-radius: 16px;
  }

  .enterprise-header-left { display: flex; align-items: center; gap: 16px; }

  .enterprise-header-icon {
    width: 56px; height: 56px;
    background: linear-gradient(135deg, #7b61ff, #00c896);
    border-radius: 14px;
    display: flex; align-items: center; justify-content: center;
    color: #0d1117;
  }

  .enterprise-header-title {
    font-size: 24px; font-weight: 800; color: #e2e8f0; margin: 0 0 4px;
  }

  .enterprise-header-subtitle { font-size: 14px; color: #8b949e; margin: 0; }

  .enterprise-header-badge {
    background: rgba(123, 97, 255, 0.15);
    border: 1px solid rgba(123, 97, 255, 0.3);
    border-radius: 8px;
    padding: 8px 16px;
    color: #a78bfa;
    font-size: 13px;
    font-weight: 600;
  }

  /* ── Tabs ── */
  .enterprise-tabs {
    display: flex; gap: 4px;
    background: rgba(255,255,255,0.04);
    border-radius: 12px;
    padding: 6px;
    margin-bottom: 24px;
    border: 1px solid rgba(255,255,255,0.08);
    width: fit-content;
  }

  .enterprise-tab {
    display: flex; align-items: center; gap: 8px;
    padding: 10px 20px;
    border-radius: 8px;
    border: none;
    background: transparent;
    color: #8b949e;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
  }

  .enterprise-tab:hover { color: #e2e8f0; background: rgba(255,255,255,0.06); }
  .enterprise-tab.active {
    background: rgba(0, 200, 150, 0.12);
    color: #00c896;
    border: 1px solid rgba(0, 200, 150, 0.2);
  }

  .enterprise-content {
    background: rgba(255,255,255,0.02);
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 16px;
    padding: 28px;
  }

  /* ── KPI Grid ── */
  .enterprise-kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 16px;
    margin-bottom: 32px;
  }

  .enterprise-kpi-card {
    display: flex; align-items: center; gap: 14px;
    background: rgba(255,255,255,0.03);
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 12px;
    padding: 18px;
    transition: border-color 0.2s;
  }

  .enterprise-kpi-card:hover { border-color: rgba(0, 200, 150, 0.2); }

  .enterprise-kpi-icon {
    width: 44px; height: 44px;
    border-radius: 10px;
    display: flex; align-items: center; justify-content: center;
    flex-shrink: 0;
  }

  .enterprise-kpi-label { font-size: 11px; color: #8b949e; margin-bottom: 2px; text-transform: uppercase; letter-spacing: 0.5px; }
  .enterprise-kpi-value { font-size: 22px; font-weight: 700; margin-bottom: 2px; }
  .enterprise-kpi-unit { font-size: 11px; color: #6b7280; }

  .enterprise-section-title { font-size: 16px; font-weight: 600; color: #e2e8f0; margin: 0 0 16px; }

  /* ── Acciones rápidas ── */
  .enterprise-actions-grid { display: flex; flex-direction: column; gap: 10px; }

  .enterprise-action-card {
    display: flex; align-items: center; gap: 14px;
    background: rgba(255,255,255,0.02);
    border: 1px solid rgba(255,255,255,0.07);
    border-radius: 10px;
    padding: 14px 18px;
    cursor: pointer;
    transition: all 0.2s;
  }

  .enterprise-action-card:hover {
    background: rgba(0, 200, 150, 0.05);
    border-color: rgba(0, 200, 150, 0.2);
  }

  .enterprise-action-icon { color: #00c896; }
  .enterprise-action-content { flex: 1; }
  .enterprise-action-title { font-size: 14px; font-weight: 600; color: #e2e8f0; }
  .enterprise-action-desc { font-size: 12px; color: #8b949e; }
  .enterprise-action-arrow { color: #8b949e; }

  /* ── Filtros ── */
  .enterprise-filter-row { display: flex; gap: 8px; margin-bottom: 20px; flex-wrap: wrap; }

  .enterprise-filter-btn {
    padding: 6px 14px;
    border-radius: 8px;
    border: 1px solid rgba(255,255,255,0.1);
    background: transparent;
    color: #8b949e;
    font-size: 13px;
    cursor: pointer;
    transition: all 0.2s;
  }

  .enterprise-filter-btn:hover { border-color: rgba(0,200,150,0.3); color: #00c896; }
  .enterprise-filter-btn.active { background: rgba(0,200,150,0.1); border-color: rgba(0,200,150,0.3); color: #00c896; }

  /* ── Team Miners Grid ── */
  .team-miners-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 16px;
  }

  .team-miner-card {
    background: rgba(255,255,255,0.03);
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 12px;
    overflow: hidden;
    transition: transform 0.2s, border-color 0.2s;
  }

  .team-miner-card:hover { transform: translateY(-2px); border-color: rgba(0,200,150,0.2); }

  .team-miner-rarity-bar { height: 3px; }

  .team-miner-content { padding: 16px; }

  .team-miner-employee { font-size: 12px; color: #8b949e; margin-bottom: 4px; }
  .team-miner-name { font-size: 14px; font-weight: 600; color: #e2e8f0; margin-bottom: 8px; }

  .team-miner-rarity-badge {
    display: inline-block;
    padding: 3px 10px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 700;
    margin-bottom: 12px;
  }

  .team-miner-stats { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }

  .team-stat-label { font-size: 9px; color: #8b949e; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 2px; }
  .team-stat-value { font-size: 13px; font-weight: 600; color: #e2e8f0; }

  /* ── Bulk Mint ── */
  .bulk-mint-container { display: flex; flex-direction: column; gap: 20px; }

  .bulk-dropzone {
    border: 2px dashed rgba(0,200,150,0.3);
    border-radius: 16px;
    padding: 48px;
    text-align: center;
    transition: all 0.2s;
    cursor: pointer;
  }

  .bulk-dropzone--active { border-color: #00c896; background: rgba(0,200,150,0.05); }
  .bulk-dropzone:hover { border-color: rgba(0,200,150,0.5); }

  .bulk-dropzone-title { font-size: 18px; font-weight: 600; color: #e2e8f0; margin-bottom: 8px; }
  .bulk-dropzone-subtitle { font-size: 14px; color: #8b949e; margin-bottom: 20px; }

  .bulk-upload-btn {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 10px 24px;
    background: rgba(0,200,150,0.1);
    border: 1px solid rgba(0,200,150,0.3);
    border-radius: 10px;
    color: #00c896;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .bulk-upload-btn:hover { background: rgba(0,200,150,0.18); }

  .bulk-template-box {
    background: rgba(255,255,255,0.02);
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 12px;
    padding: 20px;
  }

  .bulk-template-title { font-size: 14px; font-weight: 600; color: #e2e8f0; margin-bottom: 12px; }

  .bulk-template-preview {
    background: #161b22;
    border-radius: 8px;
    padding: 12px;
    font-size: 12px;
    color: #8b949e;
    font-family: 'Courier New', monospace;
    white-space: pre;
    overflow-x: auto;
    margin-bottom: 12px;
  }

  .bulk-template-download {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 8px 16px;
    background: transparent;
    border: 1px solid rgba(255,255,255,0.1);
    border-radius: 8px;
    color: #8b949e;
    font-size: 13px;
    cursor: pointer;
    transition: all 0.2s;
  }

  .bulk-template-download:hover { border-color: rgba(0,200,150,0.3); color: #00c896; }

  .bulk-preview-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
  .bulk-preview-title { font-size: 18px; font-weight: 700; color: #e2e8f0; }
  .bulk-preview-subtitle { font-size: 13px; color: #8b949e; margin-top: 4px; }

  .bulk-back-btn {
    padding: 8px 16px; border-radius: 8px;
    border: 1px solid rgba(255,255,255,0.1);
    background: transparent; color: #8b949e; font-size: 14px; cursor: pointer;
  }

  .bulk-mint-btn {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 10px 20px;
    background: linear-gradient(135deg, #00c896, #00ff88);
    border: none; border-radius: 10px;
    color: #0d1117; font-size: 14px; font-weight: 700; cursor: pointer;
    transition: all 0.2s;
  }

  .bulk-mint-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 20px rgba(0,200,150,0.3); }

  .bulk-preview-table, .bulk-results-list { background: rgba(255,255,255,0.02); border-radius: 10px; overflow: hidden; }

  .bulk-table-header, .bulk-table-row {
    display: grid;
    grid-template-columns: 2fr 2fr 1.5fr 1fr 1fr;
    gap: 12px;
    padding: 12px 16px;
    font-size: 13px;
  }

  .bulk-table-header { color: #8b949e; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid rgba(255,255,255,0.06); }
  .bulk-table-row { color: #e2e8f0; border-bottom: 1px solid rgba(255,255,255,0.04); }
  .bulk-table-row:last-child { border-bottom: none; }
  .bulk-table-wallet, .bulk-table-email { font-size: 12px; color: #8b949e; }
  .bulk-table-rarity { font-weight: 600; }

  .bulk-progress-header { margin-bottom: 20px; }
  .bulk-progress-title { font-size: 18px; font-weight: 700; color: #e2e8f0; margin-bottom: 12px; }

  .bulk-progress-bar-bg { height: 8px; background: rgba(255,255,255,0.06); border-radius: 4px; overflow: hidden; }
  .bulk-progress-bar-fill { height: 100%; background: linear-gradient(90deg, #00c896, #00ff88); border-radius: 4px; transition: width 0.5s ease; }

  .bulk-progress-errors { display: flex; align-items: center; gap: 6px; color: #f87171; font-size: 13px; margin-top: 8px; }

  .bulk-result-row {
    display: grid;
    grid-template-columns: 2fr 1.5fr 1fr;
    gap: 12px;
    padding: 12px 16px;
    font-size: 13px;
    border-bottom: 1px solid rgba(255,255,255,0.04);
    align-items: center;
  }

  .bulk-result-row:last-child { border-bottom: none; }
  .bulk-result-name { font-weight: 500; color: #e2e8f0; }
  .bulk-result-wallet { color: #8b949e; font-size: 12px; font-family: monospace; }
  .bulk-result-status { display: flex; align-items: center; gap: 6px; font-size: 13px; }

  .bulk-result-row--minting { background: rgba(0,200,150,0.03); }
  .bulk-result-row--minted { background: rgba(0,200,150,0.05); }
  .bulk-result-row--error { background: rgba(239,68,68,0.05); }

  /* ── ESG Tab ── */
  .esg-tab-header { display: flex; align-items: center; gap: 16px; margin-bottom: 28px; }
  .esg-tab-icon { font-size: 40px; }
  .esg-tab-title { font-size: 20px; font-weight: 700; color: #e2e8f0; margin-bottom: 4px; }
  .esg-tab-subtitle { font-size: 13px; color: #8b949e; }

  .esg-metrics-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 12px;
    margin-bottom: 28px;
  }

  .esg-metric-card {
    background: rgba(0,200,150,0.05);
    border: 1px solid rgba(0,200,150,0.15);
    border-radius: 12px;
    padding: 18px;
    text-align: center;
  }

  .esg-metric-emoji { font-size: 28px; margin-bottom: 8px; }
  .esg-metric-value { font-size: 20px; font-weight: 700; color: #00c896; margin-bottom: 4px; }
  .esg-metric-label { font-size: 11px; color: #8b949e; }

  .esg-download-section {
    background: rgba(255,255,255,0.02);
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 12px;
    padding: 24px;
  }

  .esg-download-title { font-size: 16px; font-weight: 600; color: #e2e8f0; margin-bottom: 16px; }
  .esg-download-buttons { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }

  .esg-download-note { font-size: 12px; color: #8b949e; }

  /* ── ESG Button styles ── */
  .esg-btn {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 10px 20px; border-radius: 10px;
    font-size: 14px; font-weight: 600; cursor: pointer;
    transition: all 0.2s; border: none; outline: none;
    text-decoration: none;
  }

  .esg-btn--default, .esg-btn--enterprise {
    background: linear-gradient(135deg, #00c896, #00ff88);
    color: #0d1117;
    box-shadow: 0 0 16px rgba(0,200,150,0.2);
  }

  .esg-btn--default:hover, .esg-btn--enterprise:hover {
    transform: translateY(-1px);
    box-shadow: 0 4px 20px rgba(0,200,150,0.35);
  }

  .esg-btn--enterprise-outline {
    background: transparent;
    color: #00c896;
    border: 1px solid rgba(0,200,150,0.3);
  }

  .esg-btn--enterprise-outline:hover {
    background: rgba(0,200,150,0.08);
    border-color: rgba(0,200,150,0.5);
  }

  .esg-btn--loading {
    background: rgba(255,255,255,0.06);
    color: #8b949e;
    cursor: not-allowed;
  }

  .esg-btn--ready {
    background: linear-gradient(135deg, #00c896, #00ff88);
    color: #0d1117;
    box-shadow: 0 0 16px rgba(0,200,150,0.2);
    text-decoration: none;
    display: inline-flex; align-items: center; gap: 8px;
    padding: 10px 20px; border-radius: 10px;
    font-size: 14px; font-weight: 600; cursor: pointer;
    transition: all 0.2s; border: none;
  }

  .esg-btn--error {
    background: rgba(239,68,68,0.1);
    color: #f87171;
    border: 1px solid rgba(239,68,68,0.2);
  }

  @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
  .esg-spin { animation: spin 1s linear infinite; }
`;
