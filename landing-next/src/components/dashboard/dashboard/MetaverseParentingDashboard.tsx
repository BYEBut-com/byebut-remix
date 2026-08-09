/**
 * MetaverseParentingDashboard - Dashboard para interfaz parental 3D
 * 
 * Versión simplificada sin Three.js complejo
 * Muestra visualización 2D de conceptos 3D para demostración
 */

import { useState } from 'react';
import { Box, Play, Pause, Clock, RotateCcw, Smartphone, AlertTriangle, Zap, Glasses, Loader2, Maximize2, Minimize2 } from 'lucide-react';
import { useMetaverseParenting } from '../../../hooks/hooks/useMetaverseParenting';
import { motion, AnimatePresence } from 'motion/react';

interface MetaverseParentingDashboardProps {
  childId?: string;
}

export function MetaverseParentingDashboard({ childId }: MetaverseParentingDashboardProps) {
  const {
    is3DEnabled,
    vrMode,
    loading,
    child3DState,
    digitalEnvironment,
    enable3D,
    disable3D,
    toggleVR,
    projectChildHologram,
    exploreTimeSpace,
    executeSpatialCommand,
    refresh,
  } = useMetaverseParenting(childId);

  const [timeTravelMode, setTimeTravelMode] = useState(false);
  const [temporalOffset, setTemporalOffset] = useState(0); // -24 a +24 horas
  const [selectedApp, setSelectedApp] = useState<string | null>(null);

  const handleTimeTravel = async (offset: number) => {
    setTemporalOffset(offset);
    if (childId) {
      await exploreTimeSpace(childId, offset);
    }
  };

  const handleBlockApp = async (appId: string) => {
    await executeSpatialCommand({
      type: 'block',
      target: appId,
      gesture: 'grab',
    });
  };

  const handleAllowApp = async (appId: string) => {
    await executeSpatialCommand({
      type: 'allow',
      target: appId,
      gesture: 'point',
    });
  };

  return (
    <div className="bg-gradient-to-br from-slate-900 via-indigo-900 to-slate-900 rounded-2xl p-6 text-white min-h-[600px]">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Box className="w-8 h-8 text-indigo-400" />
            <div className="absolute -top-1 -right-1 w-3 h-3 bg-indigo-400 rounded-full animate-pulse" />
          </div>
          <div>
            <h2 className="text-xl font-bold">Metaverse Parenting</h2>
            <p className="text-sm text-gray-400">Interfaz parental inmersiva 3D</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          {!is3DEnabled ? (
            <button
              onClick={enable3D}
              className="bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2"
            >
              <Glasses className="w-4 h-4" />
              Habilitar 3D
            </button>
          ) : (
            <>
              <button
                onClick={toggleVR}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2 ${
                  vrMode 
                    ? 'bg-purple-500 hover:bg-purple-600 text-white' 
                    : 'bg-slate-700 hover:bg-slate-600 text-white'
                }`}
              >
                <Glasses className="w-4 h-4" />
                {vrMode ? 'VR Activo' : 'Modo VR'}
              </button>
              <button
                onClick={disable3D}
                className="bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg px-4 py-2 text-sm font-medium transition-colors"
              >
                Deshabilitar
              </button>
            </>
          )}
        </div>
      </div>

      {!is3DEnabled ? (
        <div className="text-center py-12">
          <Box className="w-16 h-16 text-indigo-400 mx-auto mb-4" />
          <h3 className="text-xl font-bold mb-2">Interfaz Parental 3D</h3>
          <p className="text-gray-400 mb-4">
            Visualiza y controla la vida digital del hijo en un entorno espacial inmersivo
          </p>
          <div className="grid grid-cols-3 gap-4 max-w-2xl mx-auto">
            <div className="bg-slate-800/50 rounded-lg p-4">
              <Smartphone className="w-6 h-6 text-indigo-400 mx-auto mb-2" />
              <p className="text-sm font-medium">Avatar 3D</p>
              <p className="text-xs text-gray-400">Visualización del hijo</p>
            </div>
            <div className="bg-slate-800/50 rounded-lg p-4">
              <Clock className="w-6 h-6 text-indigo-400 mx-auto mb-2" />
              <p className="text-sm font-medium">Time Travel</p>
              <p className="text-xs text-gray-400">Ver pasado/futuro</p>
            </div>
            <div className="bg-slate-800/50 rounded-lg p-4">
              <Zap className="w-6 h-6 text-indigo-400 mx-auto mb-2" />
              <p className="text-sm font-medium">Control Espacial</p>
              <p className="text-xs text-gray-400">Gestos naturales</p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {loading && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
              <span className="ml-2 text-gray-400">Cargando entorno 3D...</span>
            </div>
          )}

          {!loading && child3DState && (
            <>
              {/* Time Travel Controls */}
              <div className="bg-slate-800/50 rounded-xl p-4 mb-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Clock className="w-5 h-5 text-indigo-400" />
                    <h3 className="font-semibold">Time-Space Parenting</h3>
                  </div>
                  <button
                    onClick={() => setTimeTravelMode(!timeTravelMode)}
                    className={`text-sm px-3 py-1 rounded-full ${
                      timeTravelMode 
                        ? 'bg-indigo-500 text-white' 
                        : 'bg-slate-700 text-gray-300'
                    }`}
                  >
                    {timeTravelMode ? 'Modo Activo' : 'Activar'}
                  </button>
                </div>
                
                {timeTravelMode && (
                  <div className="flex items-center gap-4">
                    <button
                      onClick={() => handleTimeTravel(-6)}
                      className="bg-slate-700 hover:bg-slate-600 rounded-lg px-3 py-2 text-sm"
                    >
                      -6h
                    </button>
                    <button
                      onClick={() => handleTimeTravel(-3)}
                      className="bg-slate-700 hover:bg-slate-600 rounded-lg px-3 py-2 text-sm"
                    >
                      -3h
                    </button>
                    <button
                      onClick={() => handleTimeTravel(0)}
                      className="bg-indigo-500 hover:bg-indigo-600 rounded-lg px-3 py-2 text-sm"
                    >
                      Ahora
                    </button>
                    <button
                      onClick={() => handleTimeTravel(3)}
                      className="bg-slate-700 hover:bg-slate-600 rounded-lg px-3 py-2 text-sm"
                    >
                      +3h
                    </button>
                    <button
                      onClick={() => handleTimeTravel(6)}
                      className="bg-slate-700 hover:bg-slate-600 rounded-lg px-3 py-2 text-sm"
                    >
                      +6h
                    </button>
                    <div className="flex-1 text-center text-sm text-gray-400">
                      Offset: {temporalOffset}h
                    </div>
                  </div>
                )}
              </div>

              {/* Child 3D State Visualization */}
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="bg-slate-800/50 rounded-xl p-4">
                  <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <Smartphone className="w-5 h-5 text-indigo-400" />
                    Avatar 3D del Hijo
                  </h3>
                  
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-400">Nombre:</span>
                      <span className="font-medium">{child3DState.name}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-400">Actividad:</span>
                      <span className="font-medium">{child3DState.currentActivity}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-400">Estado:</span>
                      <span className={`font-medium ${
                        child3DState.mood === 'excellent' ? 'text-green-400' :
                        child3DState.mood === 'good' ? 'text-blue-400' :
                        child3DState.mood === 'moderate' ? 'text-yellow-400' :
                        child3DState.mood === 'poor' ? 'text-orange-400' : 'text-red-400'
                      }`}>
                        {child3DState.mood}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-400">Expresión:</span>
                      <span className="font-medium capitalize">{child3DState.avatar.expression}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-800/50 rounded-xl p-4">
                  <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <Zap className="w-5 h-5 text-indigo-400" />
                    Energía Digital
                  </h3>
                  
                  <div className="flex items-center gap-4 mb-3">
                    <div className="text-4xl font-bold text-indigo-400">
                      {child3DState.energyLevel}
                    </div>
                    <div className="flex-1">
                      <div className="h-3 bg-slate-700 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${child3DState.energyLevel}%` }}
                          transition={{ duration: 1 }}
                          className={`h-full rounded-full ${
                            child3DState.energyLevel > 70 ? 'bg-green-500' :
                            child3DState.energyLevel > 40 ? 'bg-yellow-500' : 'bg-red-500'
                          }`}
                        />
                      </div>
                      <p className="text-xs text-gray-400 mt-1">
                        {child3DState.energyLevel > 70 ? 'Alta energía' :
                         child3DState.energyLevel > 40 ? 'Energía moderada' : 'Baja energía'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="bg-slate-900/50 rounded p-2">
                      <div className="text-gray-400">Screen Time</div>
                      <div className="font-medium">{child3DState.screenTimeToday}h</div>
                    </div>
                    <div className="bg-slate-900/50 rounded p-2">
                      <div className="text-gray-400">Límite</div>
                      <div className="font-medium">{child3DState.screenTimeLimit}h</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Digital Environment */}
              {digitalEnvironment && (
                <div className="bg-slate-800/50 rounded-xl p-4 mb-4">
                  <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <Box className="w-5 h-5 text-indigo-400" />
                    Entorno Digital
                  </h3>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <h4 className="text-sm font-medium mb-2">Dispositivos</h4>
                      <div className="space-y-2">
                        {digitalEnvironment.devices.map((device) => (
                          <div
                            key={device.id}
                            className={`flex items-center gap-2 p-2 rounded ${
                              device.active ? 'bg-green-500/20 border border-green-500/50' : 'bg-slate-700/50'
                            }`}
                          >
                            <Smartphone className={`w-4 h-4 ${device.active ? 'text-green-400' : 'text-gray-400'}`} />
                            <span className="text-sm">{device.type}</span>
                            {device.currentApp && (
                              <span className="text-xs text-gray-400">→ {device.currentApp}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-sm font-medium mb-2">Apps</h4>
                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {digitalEnvironment.apps.map((app) => (
                          <div
                            key={app.id}
                            onClick={() => setSelectedApp(app.id)}
                            className={`flex items-center justify-between p-2 rounded cursor-pointer transition-colors ${
                              app.blocked 
                                ? 'bg-red-500/20 border border-red-500/50' 
                                : 'bg-slate-700/50 hover:bg-slate-700'
                            } ${selectedApp === app.id ? 'ring-2 ring-indigo-500' : ''}`}
                          >
                            <div className="flex items-center gap-2">
                              <div
                                className="w-3 h-3 rounded-full"
                                style={{ backgroundColor: app.color }}
                              />
                              <span className="text-sm">{app.name}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-gray-400">{app.usageTime}h</span>
                              {app.blocked && <AlertTriangle className="w-4 h-4 text-red-400" />}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Spatial Actions */}
              {selectedApp && digitalEnvironment && (
                <div className="bg-slate-800/50 rounded-xl p-4">
                  <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <Zap className="w-5 h-5 text-indigo-400" />
                    Control Espacial
                  </h3>
                  
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => handleBlockApp(selectedApp)}
                      className="flex-1 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg py-2 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2"
                    >
                      <Pause className="w-4 h-4" />
                      Bloquear
                    </button>
                    <button
                      onClick={() => handleAllowApp(selectedApp)}
                      className="flex-1 bg-green-500/20 hover:bg-green-500/30 text-green-400 rounded-lg py-2 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2"
                    >
                      <Play className="w-4 h-4" />
                      Permitir
                    </button>
                  </div>
                </div>
              )}

              {/* VR Mode Indicator */}
              {vrMode && (
                <div className="bg-purple-500/20 border border-purple-500/50 rounded-lg p-4 flex items-center gap-3">
                  <Glasses className="w-5 h-5 text-purple-400 animate-pulse" />
                  <div>
                    <p className="font-medium text-purple-400">Modo VR Activo</p>
                    <p className="text-xs text-gray-400">Experiencia inmersiva habilitada</p>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}