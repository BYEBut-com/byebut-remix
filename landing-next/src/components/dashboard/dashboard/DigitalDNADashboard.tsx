/**
 * DigitalDNADashboard - Dashboard para visualizar Digital DNA Wellness
 * 
 * Muestra los 5 segmentos de wellness digital con visualizaciones interactivas
 * Perfil de wellness único con vulnerabilidades y recomendaciones
 */

import { useState } from 'react';
import { GitBranch, TrendingUp, AlertTriangle, Target, Brain, Heart, Activity, Clock, Smartphone, Shield, Lightbulb, Loader2 } from 'lucide-react';
import { useDigitalDNA } from '../../../hooks/hooks/useDigitalDNA';
import { motion, AnimatePresence } from 'motion/react';

interface DigitalDNADashboardProps {
  userId?: string;
}

export function DigitalDNADashboard({ userId }: DigitalDNADashboardProps) {
  const { profile, loading, error, generateRecommendations, trackEvolution, refresh } = useDigitalDNA(userId);
  const [activeTab, setActiveTab] = useState<'overview' | 'segments' | 'vulnerabilities' | 'recommendations'>('overview');
  const [showEvolution, setShowEvolution] = useState(false);
  const [evolutionData, setEvolutionData] = useState<any[]>([]);

  const handleShowEvolution = async () => {
    if (userId) {
      const data = await trackEvolution(userId);
      setEvolutionData(data);
      setShowEvolution(true);
    }
  };

  if (loading) {
    return (
      <div className="bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 rounded-2xl p-6 text-white min-h-[600px] flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-blue-400 mx-auto mb-4" />
          <p className="text-gray-400">Analizando Digital DNA...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 rounded-2xl p-6 text-white min-h-[600px]">
        <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-4 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400" />
          <p className="text-sm">{error}</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 rounded-2xl p-6 text-white min-h-[600px]">
        <div className="text-center py-12">
          <GitBranch className="w-16 h-16 text-blue-400 mx-auto mb-4" />
          <h3 className="text-xl font-bold mb-2">Digital DNA Wellness</h3>
          <p className="text-gray-400 mb-4">Analiza el perfil wellness digital único del usuario</p>
          <button
            onClick={() => userId && refresh()}
            className="bg-blue-500 hover:bg-blue-600 text-white rounded-lg px-6 py-2 font-medium transition-colors"
          >
            Analizar Digital DNA
          </button>
        </div>
      </div>
    );
  }

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case 'low': return 'text-green-400 bg-green-500/20';
      case 'medium': return 'text-yellow-400 bg-yellow-500/20';
      case 'high': return 'text-orange-400 bg-orange-500/20';
      case 'critical': return 'text-red-400 bg-red-500/20';
      default: return 'text-gray-400 bg-gray-500/20';
    }
  };

  const getRiskScore = (risk: string) => {
    switch (risk) {
      case 'low': return 25;
      case 'medium': return 50;
      case 'high': return 75;
      case 'critical': return 90;
      default: return 0;
    }
  };

  return (
    <div className="bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 rounded-2xl p-6 text-white min-h-[600px]">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="relative">
            <GitBranch className="w-8 h-8 text-blue-400" />
            <div className="absolute -top-1 -right-1 w-3 h-3 bg-blue-400 rounded-full animate-pulse" />
          </div>
          <div>
            <h2 className="text-xl font-bold">Digital DNA Wellness</h2>
            <p className="text-sm text-gray-400">Perfil wellness digital único</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <button
            onClick={handleShowEvolution}
            className="bg-slate-800 hover:bg-slate-700 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2"
          >
            <TrendingUp className="w-4 h-4" />
            Evolución
          </button>
          <button
            onClick={refresh}
            className="bg-blue-500 hover:bg-blue-600 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          >
            Refrescar
          </button>
        </div>
      </div>

      {/* Wellness Score Global */}
      <div className="bg-slate-800/50 rounded-xl p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold">Wellness Score Global</h3>
            <p className="text-sm text-gray-400">Puntuación wellness digital (0-100)</p>
          </div>
          <div className={`px-4 py-2 rounded-full text-sm font-medium ${getRiskColor(profile.riskLevel)}`}>
            {profile.riskLevel === 'low' ? 'Bien' : 
             profile.riskLevel === 'medium' ? 'Moderado' :
             profile.riskLevel === 'high' ? 'Riesgo Alto' : 'Crítico'}
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="text-5xl font-bold text-blue-400">{profile.overallWellnessScore}</div>
          <div className="flex-1">
            <div className="h-4 bg-slate-700 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${profile.overallWellnessScore}%` }}
                transition={{ duration: 1 }}
                className={`h-full rounded-full ${
                  profile.overallWellnessScore > 70 ? 'bg-green-500' :
                  profile.overallWellnessScore > 50 ? 'bg-yellow-500' :
                  profile.overallWellnessScore > 30 ? 'bg-orange-500' : 'bg-red-500'
                }`}
              />
            </div>
            <p className="text-xs text-gray-400 mt-2">
              {profile.overallWellnessScore > 70 ? 'Excelente wellness digital' :
               profile.overallWellnessScore > 50 ? 'Wellness digital moderado' :
               profile.overallWellnessScore > 30 ? 'Wellness digital needs improvement' : 'Wellness digital crítico'}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-slate-700">
        {[
          { id: 'overview', label: 'Resumen', icon: Target },
          { id: 'segments', label: 'Segmentos', icon: Brain },
          { id: 'vulnerabilities', label: 'Vulnerabilidades', icon: AlertTriangle },
          { id: 'recommendations', label: 'Recomendaciones', icon: Lightbulb },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
              activeTab === tab.id
                ? 'text-blue-400 border-blue-400'
                : 'text-gray-400 border-transparent hover:text-white'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        {activeTab === 'overview' && (
          <motion.div
            key="overview"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="grid grid-cols-5 gap-4"
          >
            {[
              { 
                name: 'Consumo', 
                icon: Activity, 
                value: profile.consumptionPatterns.overallRisk,
                score: getRiskScore(profile.consumptionPatterns.overallRisk)
              },
              { 
                name: 'Estímulos', 
                icon: Target, 
                value: profile.stimulusResponse.overallRisk,
                score: getRiskScore(profile.stimulusResponse.overallRisk)
              },
              { 
                name: 'Circadiano', 
                icon: Clock, 
                value: profile.digitalCircadian.overallRisk,
                score: getRiskScore(profile.digitalCircadian.overallRisk)
              },
              { 
                name: 'Dispositivos', 
                icon: Smartphone, 
                value: profile.deviceRelationship.overallRisk,
                score: getRiskScore(profile.deviceRelationship.overallRisk)
              },
              { 
                name: 'Resiliencia', 
                icon: Shield, 
                value: profile.digitalResilience.overallRisk,
                score: getRiskScore(profile.digitalResilience.overallRisk)
              },
            ].map((segment, i) => {
              const Icon = segment.icon;
              return (
                <div key={i} className="bg-slate-800/50 rounded-lg p-4 text-center">
                  <Icon className={`w-6 h-6 mx-auto mb-2 ${getRiskColor(segment.value).split(' ')[0]}`} />
                  <div className="text-2xl font-bold mb-1">{segment.score}</div>
                  <div className="text-xs text-gray-400">{segment.name}</div>
                  <div className={`text-xs mt-1 px-2 py-0.5 rounded-full ${getRiskColor(segment.value)}`}>
                    {segment.value}
                  </div>
                </div>
              );
            })}
          </motion.div>
        )}

        {activeTab === 'segments' && (
          <motion.div
            key="segments"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-4"
          >
            <SegmentCard
              title="Patrones de Consumo"
              icon={Activity}
              data={profile.consumptionPatterns}
              color="blue"
            />
            <SegmentCard
              title="Respuesta a Estímulos"
              icon={Target}
              data={profile.stimulusResponse}
              color="purple"
            />
            <SegmentCard
              title="Ciclos Circadianos Digitales"
              icon={Clock}
              data={profile.digitalCircadian}
              color="green"
            />
            <SegmentCard
              title="Relación con Dispositivos"
              icon={Smartphone}
              data={profile.deviceRelationship}
              color="orange"
            />
            <SegmentCard
              title="Resiliencia Digital"
              icon={Shield}
              data={profile.digitalResilience}
              color="red"
            />
          </motion.div>
        )}

        {activeTab === 'vulnerabilities' && (
          <motion.div
            key="vulnerabilities"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-3"
          >
            {profile.vulnerabilities.length === 0 ? (
              <div className="bg-slate-800/30 rounded-lg p-6 text-center text-gray-400">
                <Shield className="w-8 h-8 mx-auto mb-2 text-green-400" />
                <p>No se detectaron vulnerabilidades significativas</p>
              </div>
            ) : (
              profile.vulnerabilities.map((vuln, i) => (
                <div
                  key={i}
                  className={`bg-slate-800/50 rounded-lg p-4 border-l-4 ${
                    vuln.severity === 'critical' ? 'border-red-500' :
                    vuln.severity === 'high' ? 'border-orange-500' :
                    vuln.severity === 'medium' ? 'border-yellow-500' : 'border-green-500'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <AlertTriangle className={`w-4 h-4 ${
                          vuln.severity === 'critical' ? 'text-red-400' :
                          vuln.severity === 'high' ? 'text-orange-400' :
                          vuln.severity === 'medium' ? 'text-yellow-400' : 'text-green-400'
                        }`} />
                        <span className="font-medium">{vuln.type}</span>
                      </div>
                      <p className="text-sm text-gray-400 mb-2">{vuln.description}</p>
                      <div className="flex items-center gap-4 text-xs text-gray-500">
                        <span>Segmento: {vuln.segment}</span>
                        <span>Probabilidad: {Math.round(vuln.probability * 100)}%</span>
                      </div>
                    </div>
                    <div className={`px-3 py-1 rounded-full text-xs font-medium ${
                      vuln.severity === 'critical' ? 'bg-red-500/20 text-red-400' :
                      vuln.severity === 'high' ? 'bg-orange-500/20 text-orange-400' :
                      vuln.severity === 'medium' ? 'bg-yellow-500/20 text-yellow-400' : 'bg-green-500/20 text-green-400'
                    }`}>
                      {vuln.severity}
                    </div>
                  </div>
                </div>
              ))
            )}
          </motion.div>
        )}

        {activeTab === 'recommendations' && (
          <motion.div
            key="recommendations"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-3"
          >
            {profile.recommendations.map((rec, i) => (
              <div
                key={i}
                className="bg-slate-800/50 rounded-lg p-4 border border-slate-700 hover:border-blue-500/50 transition-colors"
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Lightbulb className="w-5 h-5 text-blue-400" />
                    <span className="font-medium">{rec.action}</span>
                  </div>
                  <div className={`px-3 py-1 rounded-full text-xs font-medium ${
                    rec.urgency === 'immediate' ? 'bg-red-500/20 text-red-400' :
                    rec.urgency === 'this_week' ? 'bg-orange-500/20 text-orange-400' :
                    rec.urgency === 'this_month' ? 'bg-yellow-500/20 text-yellow-400' : 'bg-green-500/20 text-green-400'
                  }`}>
                    {rec.urgency === 'immediate' ? 'Inmediato' :
                     rec.urgency === 'this_week' ? 'Esta semana' :
                     rec.urgency === 'this_month' ? 'Este mes' : 'Continuo'}
                  </div>
                </div>
                <p className="text-sm text-gray-400 mb-2">{rec.reason}</p>
                <p className="text-xs text-green-400">Impacto esperado: {rec.expectedImpact}</p>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Evolution Modal */}
      {showEvolution && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-slate-900 rounded-2xl p-6 max-w-2xl w-full max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold">Evolución Digital DNA</h3>
              <button
                onClick={() => setShowEvolution(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            {evolutionData.length === 0 ? (
              <p className="text-gray-400 text-center py-8">No hay datos de evolución disponibles</p>
            ) : (
              <div className="space-y-4">
                {evolutionData.map((evolution, i) => (
                  <div key={i} className="bg-slate-800/50 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm text-gray-400">
                        {new Date(evolution.updatedAt).toLocaleDateString()}
                      </span>
                      <span className="text-lg font-bold text-blue-400">
                        {evolution.overallWellnessScore}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full"
                        style={{ width: `${evolution.overallWellnessScore}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function SegmentCard({ title, icon: Icon, data, color }: any) {
  const getRiskColor = (risk: string) => {
    switch (risk) {
      case 'low': return 'text-green-400';
      case 'medium': return 'text-yellow-400';
      case 'high': return 'text-orange-400';
      case 'critical': return 'text-red-400';
      default: return 'text-gray-400';
    }
  };

  return (
    <div className="bg-slate-800/50 rounded-lg p-4">
      <div className="flex items-center gap-3 mb-3">
        <Icon className={`w-5 h-5 text-${color}-400`} />
        <h4 className="font-semibold">{title}</h4>
        <span className={`text-xs px-2 py-0.5 rounded-full ${getRiskColor(data.overallRisk)}`}>
          {data.overallRisk}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm">
        {Object.entries(data).map(([key, value]) => {
          if (key === 'overallRisk') return null;
          if (typeof value === 'object' && value !== null) return null;
          return (
            <div key={key} className="text-gray-400">
              <span className="text-gray-500">{key}:</span> {String(value)}
            </div>
          );
        })}
      </div>
    </div>
  );
}