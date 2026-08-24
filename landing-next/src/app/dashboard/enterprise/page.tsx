'use client';

import React, { useState } from 'react';
import { 
  Building2, 
  GraduationCap, 
  Leaf, 
  ShieldCheck, 
  TrendingUp, 
  Download, 
  Users, 
  Award, 
  FileSpreadsheet, 
  Calendar,
  CheckCircle2,
  Sparkles
} from 'lucide-react';

export default function EnterpriseDashboardPage() {
  const [orgType, setOrgType] = useState<'school' | 'corporate'>('school');
  const [selectedCohort, setSelectedCohort] = useState('all');
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  const schoolMetrics = {
    name: 'Colegio San Martín de Tours (Piloto 300 Alumnos)',
    totalStudents: 312,
    activeFamilies: 284,
    hoursScreenReduced: 3420,
    totalCO2AvoidedKg: 855.0,
    treesPlantedEquivalent: 39,
    topClassroom: '4to Grado B (+120h de Foco)',
    overallWellnessScore: 94,
  };

  const corporateMetrics = {
    name: 'TechFlow Solutions (100 Empleados B2B)',
    totalStudents: 104,
    activeFamilies: 98,
    hoursScreenReduced: 1980,
    totalCO2AvoidedKg: 495.0,
    treesPlantedEquivalent: 23,
    topClassroom: 'Equipo de Ingeniería (+85h Sin Notificaciones)',
    overallWellnessScore: 91,
  };

  const current = orgType === 'school' ? schoolMetrics : corporateMetrics;

  const handleDownloadReport = () => {
    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 4000);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 p-4 md:p-8">
      {/* Header */}
      <div className="max-w-7xl mx-auto mb-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              {orgType === 'school' ? <GraduationCap className="w-7 h-7" /> : <Building2 className="w-7 h-7" />}
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
                Portal Enterprise & Colegios
              </h1>
              <p className="text-sm text-slate-400">
                Auditoría ESG Scope 2/3 y telemetría grupal de bienestar digital.
              </p>
            </div>
          </div>
        </div>

        {/* Toggle Mode & Action */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="bg-slate-900 border border-slate-800 p-1 rounded-xl flex gap-1">
            <button
              onClick={() => setOrgType('school')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                orgType === 'school'
                  ? 'bg-emerald-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <GraduationCap className="w-4 h-4" /> Colegios
            </button>
            <button
              onClick={() => setOrgType('corporate')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                orgType === 'corporate'
                  ? 'bg-emerald-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Building2 className="w-4 h-4" /> Empresas B2B
            </button>
          </div>

          <button
            onClick={handleDownloadReport}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs transition border border-slate-700 cursor-pointer shadow-lg"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            {downloadSuccess ? 'Certificado ESG Generado' : 'Descargar Reporte ESG (PDF)'}
          </button>
        </div>
      </div>

      {/* Organization Banner */}
      <div className="max-w-7xl mx-auto mb-8 p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900/90 to-slate-950 border border-slate-800 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <span className="text-xs uppercase font-mono tracking-widest text-emerald-400 block mb-1">
            {orgType === 'school' ? 'PROGRAMA DE BIENESTAR ESCOLAR' : 'RETO ESG CORPORATIVO 30 DÍAS'}
          </span>
          <h2 className="text-2xl font-black text-slate-100">{current.name}</h2>
          <p className="text-xs text-slate-400 mt-1 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" /> Telemetría agregada certificada bajo estándar ISO 14064-1
          </p>
        </div>
        <div className="text-right">
          <span className="text-xs text-slate-400 block mb-0.5">Índice de Salud Digital</span>
          <span className="text-3xl font-black text-emerald-400">{current.overallWellnessScore}/100</span>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 backdrop-blur-xl shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
            <span>USUARIOS ACTIVOS</span>
            <Users className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-3xl font-black text-slate-100 font-mono">
            {current.totalStudents} <span className="text-sm font-normal text-cyan-400">{orgType === 'school' ? 'alumnos' : 'empleados'}</span>
          </div>
          <div className="text-xs text-slate-400 mt-2">
            {current.activeFamilies} familias participando activamente
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 backdrop-blur-xl shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
            <span>HORAS DE DESCONEXIÓN</span>
            <TrendingUp className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-3xl font-black text-slate-100 font-mono">
            {current.hoursScreenReduced} <span className="text-sm font-normal text-amber-400">horas</span>
          </div>
          <div className="text-xs text-emerald-400 mt-2 flex items-center gap-1 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" /> +28% de foco en el aula/trabajo
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 backdrop-blur-xl shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
            <span>CO₂ EVITADO (SCOPE 2/3)</span>
            <Leaf className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-black text-emerald-400 font-mono">
            {current.totalCO2AvoidedKg} <span className="text-sm font-normal text-emerald-300">kg CO₂</span>
          </div>
          <div className="text-xs text-slate-400 mt-2">
            Equivalente a {current.treesPlantedEquivalent} árboles plantados
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-950/40 to-slate-900 border border-emerald-500/30 backdrop-blur-xl shadow-xl">
          <div className="text-xs text-emerald-300 font-semibold mb-1">GRUPO DESTACADO</div>
          <div className="text-base font-bold text-slate-100 mb-2">{current.topClassroom}</div>
          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[11px] font-mono">
            <Award className="w-3.5 h-3.5" /> Genesis Badge Ganado
          </div>
        </div>
      </div>

      {/* Reports and Compliance Section */}
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl">
          <h3 className="text-lg font-bold text-slate-100 mb-4 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
            Certificados de Impacto Emitidos
          </h3>
          <div className="space-y-3 text-xs">
            <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center justify-between">
              <div>
                <span className="font-bold text-slate-200 block text-sm">Certificado Scope 2 Q3-2026</span>
                <span className="text-slate-400 font-mono">ID: BYEBUT-ESG-SANMARTIN-2026-Q3</span>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 font-mono font-bold">
                Auditado On-Chain
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center justify-between">
              <div>
                <span className="font-bold text-slate-200 block text-sm">Certificado de Bienestar Escolar</span>
                <span className="text-slate-400 font-mono">300 Alumnos • Torneo de Desconexión Digital</span>
              </div>
              <span className="px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-400 font-mono font-bold">
                Completado
              </span>
            </div>
          </div>
        </div>

        <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-100 mb-2 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-400" />
              Lanzar Nuevo Desafío Grupal
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Crea torneos de desconexión entre aulas o departamentos corporativos para incentivar hábitos de descanso y foco.
            </p>
          </div>
          <button
            onClick={() => alert('Modal de configuración de nuevo torneo institucional iniciado.')}
            className="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition cursor-pointer shadow-lg shadow-emerald-500/20"
          >
            Configurar Torneo de 30 Días
          </button>
        </div>
      </div>
    </div>
  );
}
