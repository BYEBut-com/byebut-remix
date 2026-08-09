/**
 * StorageModeSelector - UI para selector de modo de almacenamiento
 * 
 * Implementa:
 * - Selector visual de 3 modos (local, cloud, hybrid)
 * - Explicación detallada de cada modo
 * - Herramienta de migración
 * - Indicador visual de modo actual
 */

import { useState } from 'react';
import { Database, Cloud, Lock, CheckCircle, AlertTriangle, RefreshCw, Download, Info, Shield, Zap, Server, HardDrive, ArrowUp, ArrowDown } from 'lucide-react';
import { useStorageModeSelector } from '../../../hooks/hooks/useStorageModeSelector';
import { motion, AnimatePresence } from 'motion/react';

interface StorageModeSelectorProps {
  userId?: string;
}

export function StorageModeSelector({ userId }: StorageModeSelectorProps) {
  const {
    currentMode,
    migrationProgress,
    isMigrating,
    modeInfo,
    setStorageMode,
    startMigration,
    cancelMigration,
    getModeRecommendation,
  } = useStorageModeSelector(userId);

  const [selectedMode, setSelectedMode] = useState<'local' | 'cloud' | 'hybrid' | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [showMigration, setShowMigration] = useState(false);

  const recommendation = getModeRecommendation();

  const handleModeChange = async (mode: 'local' | 'cloud' | 'hybrid') => {
    setSelectedMode(mode);
    await setStorageMode(mode);
  };

  const handleMigration = async () => {
    if (currentMode !== 'local') {
      await startMigration(currentMode, 'local');
    }
  };

  const getModeIcon = (mode: 'local' | 'cloud' | 'hybrid') => {
    switch (mode) {
      case 'local': return HardDrive;
      case 'cloud': return Cloud;
      case 'hybrid': return Server;
    }
  };

  const getModeColor = (mode: 'local' | 'cloud' | 'hybrid') => {
    switch (mode) {
      case 'local': return 'text-green-400';
      case 'cloud': return 'text-blue-400';
      case 'hybrid': return 'text-purple-400';
    }
  };

  const getModeGradient = (mode: 'local' | 'cloud' | 'hybrid') => {
    switch (mode) {
      case 'local': return 'from-green-500/20 to-slate-900/30';
      case 'cloud': return 'from-blue-500/20 to-slate-900/30';
      case 'hybrid': return 'from-purple-500/20 to-slate-900/30';
    }
  };

  return (
    <div className="bg-gradient-to-br from-slate-900 via-teal-900 to-slate-900 rounded-2xl p-6 text-white">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Database className="w-8 h-8 text-teal-400" />
          <div>
            <h2 className="text-xl font-bold">Modo de Almacenamiento</h2>
            <p className="text-sm text-gray-400">Configura cómo se almacenan tus datos</p>
          </div>
        </div>
        
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm ${
          currentMode === 'local' ? 'bg-green-500/20 text-green-400' :
          currentMode === 'cloud' ? 'bg-blue-500/20 text-blue-400' :
          'bg-purple-500/20 text-purple-400'
        }`}>
          {(() => {
            const Icon = getModeIcon(currentMode);
            return Icon && <Icon className="w-4 h-4" />;
          })()}
          {modeInfo[currentMode].name}
        </div>
      </div>

      {/* Recommendation Banner */}
      {recommendation.recommended !== currentMode && (
        <div className="bg-indigo-500/20 border border-indigo-500/50 rounded-lg p-4 mb-6 flex items-center gap-3">
          <Info className="w-5 h-5 text-indigo-400" />
          <div className="flex-1">
            <p className="text-sm font-medium text-indigo-300">
              Recomendación: {modeInfo[recommendation.recommended].name}
            </p>
            <p className="text-xs text-gray-400">{recommendation.reason}</p>
          </div>
          <button
            onClick={() => handleModeChange(recommendation.recommended)}
            className="bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          >
            Aplicar
          </button>
        </div>
      )}

      {/* Mode Selection */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {(Object.keys(modeInfo) as Array<'local' | 'cloud' | 'hybrid'>).map((mode) => {
          const Icon = getModeIcon(mode);
          const info = modeInfo[mode];
          const isSelected = currentMode === mode;
          
          return (
            <button
              key={mode}
              onClick={() => handleModeChange(mode)}
              className={`relative p-6 rounded-xl border-2 transition-all text-left ${
                isSelected
                  ? `border-${mode === 'local' ? 'green' : mode === 'cloud' ? 'blue' : 'purple'}-500 bg-gradient-to-br ${getModeGradient(mode)}`
                  : 'border-slate-700 hover:border-slate-600 bg-slate-800/50'
              }`}
            >
              {isSelected && (
                <div className="absolute top-3 right-3">
                  <CheckCircle className={`w-5 h-5 ${getModeColor(mode)}`} />
                </div>
              )}
              
              <Icon className={`w-8 h-8 mb-3 ${getModeColor(mode)}`} />
              <h3 className="font-semibold mb-2">{info.name}</h3>
              <p className="text-xs text-gray-400 mb-3">{info.description}</p>
              
              <div className="space-y-1">
                <div className="text-xs">
                  <span className="text-gray-500">Use case:</span>
                  <span className="text-gray-300 ml-1">{info.useCase}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Mode Details */}
      <AnimatePresence>
        {showDetails && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="bg-slate-800/50 rounded-xl p-6 mb-6"
          >
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <Info className="w-5 h-5 text-teal-400" />
              Detalles de {modeInfo[currentMode].name}
            </h3>
            
            <div className="grid grid-cols-2 gap-6">
              <div>
                <h4 className="font-medium mb-2 text-green-400 flex items-center gap-2">
                  <CheckCircle className="w-4 h-4" />
                  Beneficios
                </h4>
                <ul className="space-y-1">
                  {modeInfo[currentMode].benefits.map((benefit, i) => (
                    <li key={i} className="text-xs text-gray-300 flex items-start gap-2">
                      <span className="text-green-400 mt-0.5">✓</span>
                      {benefit}
                    </li>
                  ))}
                </ul>
              </div>
              
              <div>
                <h4 className="font-medium mb-2 text-orange-400 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  Consideraciones
                </h4>
                <ul className="space-y-1">
                  {modeInfo[currentMode].drawbacks.map((drawback, i) => (
                    <li key={i} className="text-xs text-gray-300 flex items-start gap-2">
                      <span className="text-orange-400 mt-0.5">!</span>
                      {drawback}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toggle Details */}
      <button
        onClick={() => setShowDetails(!showDetails)}
        className="w-full bg-slate-800/50 hover:bg-slate-800 text-gray-300 rounded-lg py-2 px-4 text-sm font-medium transition-colors mb-6 flex items-center justify-center gap-2"
      >
        {showDetails ? 'Ocultar detalles' : 'Ver detalles'}
        {showDetails ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
      </button>

      {/* Migration Tool */}
      {currentMode !== 'local' && (
        <div className="bg-slate-800/50 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Download className="w-5 h-5 text-teal-400" />
              <h3 className="font-semibold">Migrar a Local-First</h3>
            </div>
            <button
              onClick={() => setShowMigration(!showMigration)}
              className="text-teal-400 hover:text-teal-300 text-sm"
            >
              {showMigration ? 'Cancelar' : 'Iniciar'}
            </button>
          </div>
          
          {showMigration && (
            <div className="space-y-4">
              {!isMigrating ? (
                <div>
                  <p className="text-sm text-gray-400 mb-4">
                    Migrar tus datos de {modeInfo[currentMode].name} a Local-First.
                    Esto copiará todos tus datos al dispositivo y activará el modo local.
                  </p>
                  
                  <div className="flex gap-3">
                    <button
                      onClick={handleMigration}
                      className="flex-1 bg-teal-500 hover:bg-teal-600 text-white rounded-lg py-2 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      Iniciar Migración
                    </button>
                    <button
                      onClick={() => setShowMigration(false)}
                      className="px-4 py-2 text-gray-400 hover:text-white rounded-lg text-sm font-medium transition-colors"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-gray-400">Progreso de migración...</span>
                    <span className="text-sm font-medium text-teal-400">{migrationProgress}%</span>
                  </div>
                  
                  <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${migrationProgress}%` }}
                      transition={{ duration: 0.5 }}
                      className="h-full bg-teal-500 rounded-full"
                    />
                  </div>
                  
                  {migrationProgress === 100 && (
                    <div className="mt-4 p-4 bg-green-500/20 border border-green-500/50 rounded-lg">
                      <CheckCircle className="w-5 h-5 text-green-400 inline mr-2" />
                      <span className="text-sm text-green-400">Migración completada</span>
                    </div>
                  )}
                  
                  <button
                    onClick={cancelMigration}
                    className="mt-4 w-full bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg py-2 px-4 text-sm font-medium transition-colors"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Privacy Indicator */}
      <div className="bg-slate-800/50 rounded-xl p-4 flex items-center gap-3">
        <Shield className="w-5 h-5 text-teal-400" />
        <div className="flex-1">
          <p className="text-sm font-medium">Nivel de Privacidad</p>
          <p className="text-xs text-gray-400">
            {currentMode === 'local' ? 'Máxima privacidad - datos en dispositivo' :
             currentMode === 'cloud' ? 'Privacidad estándar - datos en nube' :
             'Alta privacidad - datos críticos en dispositivo'}
          </p>
        </div>
        <div className={`w-3 h-3 rounded-full ${
          currentMode === 'local' ? 'bg-green-500' :
          currentMode === 'cloud' ? 'bg-yellow-500' : 'bg-teal-500'
        }`} />
      </div>
    </div>
  );
}