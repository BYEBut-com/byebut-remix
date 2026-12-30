'use client';

import { useState, useRef } from 'react';
import { X, Download, Upload, RotateCcw, Save } from 'lucide-react';
import { useSettings } from './hooks/useSettings';
import { shortcutToString } from './types/settings';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

interface SettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SettingsModal({ open, onOpenChange }: SettingsModalProps) {
  const {
    settings,
    updateSection,
    resetSection,
    resetAll,
    downloadSettings,
    uploadSettings,
  } = useSettings();

  const [activeTab, setActiveTab] = useState('general');
  const [importMessage, setImportMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const result = await uploadSettings(file);
    if (result.success) {
      setImportMessage({ type: 'success', text: 'Ajustes importados correctamente' });
      setTimeout(() => setImportMessage(null), 3000);
    } else {
      setImportMessage({ type: 'error', text: result.error || 'Error al importar' });
      setTimeout(() => setImportMessage(null), 3000);
    }

    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-full max-w-3xl overflow-y-auto bg-[#0B0F19] border-[#1a1f2e]">
        <DialogHeader className="border-b border-[#1a1f2e] pb-4">
          <DialogTitle className="text-xl font-semibold text-white">Ajustes de Studio 3D</DialogTitle>
          <DialogDescription className="text-[#8b92a9]">
            Personaliza tus preferencias, viewport, generación y exportación
          </DialogDescription>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-4">
          <TabsList className="grid w-full grid-cols-5 bg-[#1a1f2e] border border-[#2a3142]">
            <TabsTrigger
              value="general"
              className="text-[#8b92a9] data-[state=active]:text-white data-[state=active]:bg-[#0f1419]"
            >
              General
            </TabsTrigger>
            <TabsTrigger
              value="viewport"
              className="text-[#8b92a9] data-[state=active]:text-white data-[state=active]:bg-[#0f1419]"
            >
              Viewport
            </TabsTrigger>
            <TabsTrigger
              value="generation"
              className="text-[#8b92a9] data-[state=active]:text-white data-[state=active]:bg-[#0f1419]"
            >
              Generación
            </TabsTrigger>
            <TabsTrigger
              value="export"
              className="text-[#8b92a9] data-[state=active]:text-white data-[state=active]:bg-[#0f1419]"
            >
              Export
            </TabsTrigger>
            <TabsTrigger
              value="shortcuts"
              className="text-[#8b92a9] data-[state=active]:text-white data-[state=active]:bg-[#0f1419]"
            >
              Atajos
            </TabsTrigger>
          </TabsList>

          {/* TAB: General */}
          <TabsContent value="general" className="space-y-6 mt-6">
            <div className="space-y-4">
              <SettingGroup label="Unidades" tooltip="Unidad por defecto para medidas">
                <Select
                  value={settings.general.units}
                  onValueChange={(value: any) =>
                    updateSection('general', { units: value })
                  }
                >
                  <SelectTrigger className="w-full bg-[#1a1f2e] border-[#2a3142] text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#1a1f2e] border-[#2a3142]">
                    <SelectItem value="millimeters" className="text-white">
                      Milímetros (mm) — CAD
                    </SelectItem>
                    <SelectItem value="centimeters" className="text-white">
                      Centímetros (cm) — Muebles
                    </SelectItem>
                    <SelectItem value="meters" className="text-white">
                      Metros (m) — Arquitectura
                    </SelectItem>
                  </SelectContent>
                </Select>
              </SettingGroup>

              <SettingGroup label="Idioma" tooltip="Idioma de la interfaz">
                <Select
                  value={settings.general.language}
                  onValueChange={(value: any) =>
                    updateSection('general', { language: value })
                  }
                >
                  <SelectTrigger className="w-full bg-[#1a1f2e] border-[#2a3142] text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#1a1f2e] border-[#2a3142]">
                    <SelectItem value="es" className="text-white">
                      Español
                    </SelectItem>
                    <SelectItem value="en" className="text-white">
                      English
                    </SelectItem>
                  </SelectContent>
                </Select>
              </SettingGroup>

              <SettingGroup label="Tema" tooltip="Tema visual de la aplicación">
                <Select
                  value={settings.general.theme}
                  onValueChange={(value: any) =>
                    updateSection('general', { theme: value })
                  }
                >
                  <SelectTrigger className="w-full bg-[#1a1f2e] border-[#2a3142] text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#1a1f2e] border-[#2a3142]">
                    <SelectItem value="dark" className="text-white">
                      Oscuro
                    </SelectItem>
                    <SelectItem value="light" className="text-white">
                      Claro
                    </SelectItem>
                    <SelectItem value="system" className="text-white">
                      Sistema
                    </SelectItem>
                  </SelectContent>
                </Select>
              </SettingGroup>

              <SettingGroup label="Auto-guardado" tooltip="Guardar automáticamente cambios">
                <div className="flex items-center gap-3">
                  <Switch
                    checked={settings.general.autoSave}
                    onCheckedChange={(checked) =>
                      updateSection('general', { autoSave: checked })
                    }
                    className="bg-[#2a3142]"
                  />
                  <span className="text-sm text-[#8b92a9]">
                    {settings.general.autoSave ? 'Activado' : 'Desactivado'}
                  </span>
                </div>
              </SettingGroup>

              <SettingGroup label="Formato de export automático" tooltip="Formato predeterminado">
                <Select
                  value={settings.general.autoExportFormat}
                  onValueChange={(value: any) =>
                    updateSection('general', { autoExportFormat: value })
                  }
                >
                  <SelectTrigger className="w-full bg-[#1a1f2e] border-[#2a3142] text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#1a1f2e] border-[#2a3142]">
                    <SelectItem value="GLB" className="text-white">
                      GLB (Recomendado)
                    </SelectItem>
                    <SelectItem value="STL" className="text-white">
                      STL (CAD/Impresión 3D)
                    </SelectItem>
                    <SelectItem value="OBJ" className="text-white">
                      OBJ (Compatible)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </SettingGroup>

              <Button
                onClick={() => resetSection('general')}
                variant="outline"
                size="sm"
                className="w-full border-[#2a3142] text-[#8b92a9] hover:bg-[#1a1f2e]"
              >
                <RotateCcw className="w-4 h-4 mr-2" />
                Resetear sección
              </Button>
            </div>
          </TabsContent>

          {/* TAB: Viewport */}
          <TabsContent value="viewport" className="space-y-6 mt-6">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <SettingGroup label="Grid visible" tooltip="Mostrar grid en el viewport">
                  <Switch
                    checked={settings.viewport.gridVisible}
                    onCheckedChange={(checked) =>
                      updateSection('viewport', { gridVisible: checked })
                    }
                    className="bg-[#2a3142]"
                  />
                </SettingGroup>

                <SettingGroup label="Snap a grid" tooltip="Atrapar objetos a grid">
                  <Switch
                    checked={settings.viewport.snapToGrid}
                    onCheckedChange={(checked) =>
                      updateSection('viewport', { snapToGrid: checked })
                    }
                    className="bg-[#2a3142]"
                  />
                </SettingGroup>
              </div>

              <SettingGroup label="Tamaño de grid" tooltip="Espaciado del grid">
                <Select
                  value={settings.viewport.gridSize}
                  onValueChange={(value) =>
                    updateSection('viewport', { gridSize: value })
                  }
                >
                  <SelectTrigger className="w-full bg-[#1a1f2e] border-[#2a3142] text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#1a1f2e] border-[#2a3142]">
                    <SelectItem value="1" className="text-white">
                      1 unidad
                    </SelectItem>
                    <SelectItem value="5" className="text-white">
                      5 unidades
                    </SelectItem>
                    <SelectItem value="10" className="text-white">
                      10 unidades
                    </SelectItem>
                    <SelectItem value="50" className="text-white">
                      50 unidades
                    </SelectItem>
                  </SelectContent>
                </Select>
              </SettingGroup>

              <SettingGroup label="Tamaño del gizmo" tooltip="Tamaño de los controles de transformación">
                <div className="space-y-2">
                  <Slider
                    value={[settings.viewport.gizmoSize]}
                    onValueChange={(value) =>
                      updateSection('viewport', { gizmoSize: value[0] })
                    }
                    min={0.1}
                    max={5}
                    step={0.1}
                    className="w-full"
                  />
                  <span className="text-xs text-[#8b92a9]">{settings.viewport.gizmoSize.toFixed(1)}</span>
                </div>
              </SettingGroup>

              <SettingGroup label="Opacidad del gizmo" tooltip="Transparencia de los controles">
                <div className="space-y-2">
                  <Slider
                    value={[settings.viewport.gizmoOpacity]}
                    onValueChange={(value) =>
                      updateSection('viewport', { gizmoOpacity: value[0] })
                    }
                    min={0}
                    max={1}
                    step={0.05}
                    className="w-full"
                  />
                  <span className="text-xs text-[#8b92a9]">{(settings.viewport.gizmoOpacity * 100).toFixed(0)}%</span>
                </div>
              </SettingGroup>

              <SettingGroup label="Modo gizmo" tooltip="Local o Global">
                <Select
                  value={settings.viewport.gizmoMode}
                  onValueChange={(value: any) =>
                    updateSection('viewport', { gizmoMode: value })
                  }
                >
                  <SelectTrigger className="w-full bg-[#1a1f2e] border-[#2a3142] text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#1a1f2e] border-[#2a3142]">
                    <SelectItem value="local" className="text-white">
                      Local
                    </SelectItem>
                    <SelectItem value="global" className="text-white">
                      Global
                    </SelectItem>
                  </SelectContent>
                </Select>
              </SettingGroup>

              <div className="grid grid-cols-2 gap-4">
                <SettingGroup label="FOV Cámara" tooltip="Campo de visión (45-90°)">
                  <div className="space-y-2">
                    <Slider
                      value={[settings.viewport.cameraFOV]}
                      onValueChange={(value) =>
                        updateSection('viewport', { cameraFOV: value[0] })
                      }
                      min={45}
                      max={90}
                      step={1}
                      className="w-full"
                    />
                    <span className="text-xs text-[#8b92a9]">{settings.viewport.cameraFOV}°</span>
                  </div>
                </SettingGroup>

                <SettingGroup label="Near plane" tooltip="Plano cercano">
                  <Input
                    type="number"
                    value={settings.viewport.cameraNear}
                    onChange={(e) =>
                      updateSection('viewport', { cameraNear: parseFloat(e.target.value) })
                    }
                    min="0.01"
                    step="0.01"
                    className="bg-[#1a1f2e] border-[#2a3142] text-white"
                  />
                </SettingGroup>
              </div>

              <SettingGroup label="Far plane" tooltip="Plano lejano">
                <Input
                  type="number"
                  value={settings.viewport.cameraFar}
                  onChange={(e) =>
                    updateSection('viewport', { cameraFar: parseFloat(e.target.value) })
                  }
                  min="100"
                  step="100"
                  className="bg-[#1a1f2e] border-[#2a3142] text-white"
                />
              </SettingGroup>

              <div className="grid grid-cols-2 gap-4">
                <SettingGroup label="Intensidad ambiental" tooltip="Iluminación ambiente (0-2)">
                  <div className="space-y-2">
                    <Slider
                      value={[settings.viewport.ambientIntensity]}
                      onValueChange={(value) =>
                        updateSection('viewport', { ambientIntensity: value[0] })
                      }
                      min={0}
                      max={2}
                      step={0.05}
                      className="w-full"
                    />
                    <span className="text-xs text-[#8b92a9]">{settings.viewport.ambientIntensity.toFixed(2)}</span>
                  </div>
                </SettingGroup>

                <SettingGroup label="Intensidad direccional" tooltip="Iluminación directa (0-2)">
                  <div className="space-y-2">
                    <Slider
                      value={[settings.viewport.directionalIntensity]}
                      onValueChange={(value) =>
                        updateSection('viewport', { directionalIntensity: value[0] })
                      }
                      min={0}
                      max={2}
                      step={0.05}
                      className="w-full"
                    />
                    <span className="text-xs text-[#8b92a9]">{settings.viewport.directionalIntensity.toFixed(2)}</span>
                  </div>
                </SettingGroup>
              </div>

              <SettingGroup label="Color de fondo" tooltip="Color del fondo del viewport">
                <div className="flex gap-2">
                  <Input
                    type="color"
                    value={settings.viewport.backgroundColor}
                    onChange={(e) =>
                      updateSection('viewport', { backgroundColor: e.target.value })
                    }
                    className="w-16 h-10 bg-[#1a1f2e] border-[#2a3142] cursor-pointer"
                  />
                  <Input
                    type="text"
                    value={settings.viewport.backgroundColor}
                    onChange={(e) =>
                      updateSection('viewport', { backgroundColor: e.target.value })
                    }
                    className="flex-1 bg-[#1a1f2e] border-[#2a3142] text-white text-xs"
                  />
                </div>
              </SettingGroup>

              <Button
                onClick={() => resetSection('viewport')}
                variant="outline"
                size="sm"
                className="w-full border-[#2a3142] text-[#8b92a9] hover:bg-[#1a1f2e]"
              >
                <RotateCcw className="w-4 h-4 mr-2" />
                Resetear sección
              </Button>
            </div>
          </TabsContent>

          {/* TAB: Generation */}
          <TabsContent value="generation" className="space-y-6 mt-6">
            <div className="space-y-4">
              <SettingGroup label="Resolución" tooltip="Calidad vs velocidad">
                <Select
                  value={settings.generation.resolution}
                  onValueChange={(value: any) =>
                    updateSection('generation', { resolution: value })
                  }
                >
                  <SelectTrigger className="w-full bg-[#1a1f2e] border-[#2a3142] text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#1a1f2e] border-[#2a3142]">
                    <SelectItem value="low" className="text-white">
                      Baja (Rápido)
                    </SelectItem>
                    <SelectItem value="medium" className="text-white">
                      Media (Balanceado)
                    </SelectItem>
                    <SelectItem value="high" className="text-white">
                      Alta (Calidad)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </SettingGroup>

              <div className="space-y-3">
                <SettingGroup label="Aplicar suavizado" tooltip="Smooth geometry">
                  <Switch
                    checked={settings.generation.applySmoothing}
                    onCheckedChange={(checked) =>
                      updateSection('generation', { applySmoothing: checked })
                    }
                    className="bg-[#2a3142]"
                  />
                </SettingGroup>

                <SettingGroup label="Aplicar texturas" tooltip="Incluir texturas en generación">
                  <Switch
                    checked={settings.generation.applyTextures}
                    onCheckedChange={(checked) =>
                      updateSection('generation', { applyTextures: checked })
                    }
                    className="bg-[#2a3142]"
                  />
                </SettingGroup>

                <SettingGroup label="Instancing" tooltip="Reutilizar geometrías en escenas">
                  <Switch
                    checked={settings.generation.instancing}
                    onCheckedChange={(checked) =>
                      updateSection('generation', { instancing: checked })
                    }
                    className="bg-[#2a3142]"
                  />
                </SettingGroup>
              </div>

              <SettingGroup label="Material por defecto" tooltip="Material predeterminado">
                <Select
                  value={settings.generation.defaultMaterial}
                  onValueChange={(value: any) =>
                    updateSection('generation', { defaultMaterial: value })
                  }
                >
                  <SelectTrigger className="w-full bg-[#1a1f2e] border-[#2a3142] text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#1a1f2e] border-[#2a3142]">
                    <SelectItem value="generic" className="text-white">
                      Genérico
                    </SelectItem>
                    <SelectItem value="slate" className="text-white">
                      Slate (Oscuro)
                    </SelectItem>
                    <SelectItem value="custom" className="text-white">
                      Personalizado
                    </SelectItem>
                  </SelectContent>
                </Select>
              </SettingGroup>

              <Button
                onClick={() => resetSection('generation')}
                variant="outline"
                size="sm"
                className="w-full border-[#2a3142] text-[#8b92a9] hover:bg-[#1a1f2e]"
              >
                <RotateCcw className="w-4 h-4 mr-2" />
                Resetear sección
              </Button>
            </div>
          </TabsContent>

          {/* TAB: Export */}
          <TabsContent value="export" className="space-y-6 mt-6">
            <div className="space-y-4">
              <div className="bg-[#1a1f2e] border border-[#2a3142] rounded-lg p-4">
                <h3 className="text-sm font-semibold text-white mb-3">GLB</h3>
                <div className="space-y-2">
                  <SettingGroup label="Compresión Draco" tooltip="Comprimir geometría">
                    <Switch
                      checked={settings.export.glb.compressionDraco}
                      onCheckedChange={(checked) =>
                        updateSection('export', {
                          glb: { ...settings.export.glb, compressionDraco: checked },
                        })
                      }
                      className="bg-[#2a3142]"
                    />
                  </SettingGroup>
                  <SettingGroup label="Binario" tooltip="Formato binario">
                    <Switch
                      checked={settings.export.glb.binary}
                      onCheckedChange={(checked) =>
                        updateSection('export', {
                          glb: { ...settings.export.glb, binary: checked },
                        })
                      }
                      className="bg-[#2a3142]"
                    />
                  </SettingGroup>
                </div>
              </div>

              <div className="bg-[#1a1f2e] border border-[#2a3142] rounded-lg p-4">
                <h3 className="text-sm font-semibold text-white mb-3">STL</h3>
                <SettingGroup label="Binario" tooltip="Formato binario vs ASCII">
                  <Switch
                    checked={settings.export.stl.binary}
                    onCheckedChange={(checked) =>
                      updateSection('export', {
                        stl: { ...settings.export.stl, binary: checked },
                      })
                    }
                    className="bg-[#2a3142]"
                  />
                </SettingGroup>
              </div>

              <div className="bg-[#1a1f2e] border border-[#2a3142] rounded-lg p-4">
                <h3 className="text-sm font-semibold text-white mb-3">OBJ</h3>
                <div className="space-y-2">
                  <SettingGroup label="Incluir materiales" tooltip="MTL file">
                    <Switch
                      checked={settings.export.obj.includeMaterials}
                      onCheckedChange={(checked) =>
                        updateSection('export', {
                          obj: { ...settings.export.obj, includeMaterials: checked },
                        })
                      }
                      className="bg-[#2a3142]"
                    />
                  </SettingGroup>
                  <SettingGroup label="Incluir normales" tooltip="Vertex normals">
                    <Switch
                      checked={settings.export.obj.includeNormals}
                      onCheckedChange={(checked) =>
                        updateSection('export', {
                          obj: { ...settings.export.obj, includeNormals: checked },
                        })
                      }
                      className="bg-[#2a3142]"
                    />
                  </SettingGroup>
                </div>
              </div>

              <div className="bg-[#1a1f2e] border border-[#2a3142] rounded-lg p-4">
                <h3 className="text-sm font-semibold text-white mb-3">STEP (CAD)</h3>
                <div className="space-y-3">
                  <SettingGroup label="Precisión" tooltip="0.001-0.1">
                    <Input
                      type="number"
                      value={settings.export.step.precision}
                      onChange={(e) =>
                        updateSection('export', {
                          step: { ...settings.export.step, precision: parseFloat(e.target.value) },
                        })
                      }
                      min="0.001"
                      max="0.1"
                      step="0.001"
                      className="bg-[#1a1f2e] border-[#2a3142] text-white"
                    />
                  </SettingGroup>
                  <SettingGroup label="Tolerancia angular" tooltip="1-10 grados">
                    <Input
                      type="number"
                      value={settings.export.step.angleTolerance}
                      onChange={(e) =>
                        updateSection('export', {
                          step: { ...settings.export.step, angleTolerance: parseFloat(e.target.value) },
                        })
                      }
                      min="1"
                      max="10"
                      step="0.1"
                      className="bg-[#1a1f2e] border-[#2a3142] text-white"
                    />
                  </SettingGroup>
                </div>
              </div>

              <div className="bg-[#1a1f2e] border border-[#2a3142] rounded-lg p-4">
                <h3 className="text-sm font-semibold text-white mb-3">DXF (CAD/Planos)</h3>
                <div className="space-y-3">
                  <SettingGroup label="Unidades" tooltip="Unidad del archivo">
                    <Select
                      value={settings.export.dxf.units}
                      onValueChange={(value) =>
                        updateSection('export', {
                          dxf: { ...settings.export.dxf, units: value as 'mm' | 'inch' },
                        })
                      }
                    >
                      <SelectTrigger className="w-full bg-[#1a1f2e] border-[#2a3142] text-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-[#1a1f2e] border-[#2a3142]">
                        <SelectItem value="mm" className="text-white">
                          Milímetros
                        </SelectItem>
                        <SelectItem value="inch" className="text-white">
                          Pulgadas
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </SettingGroup>
                  <SettingGroup label="Nombre de layer" tooltip="Layer predeterminado">
                    <Input
                      type="text"
                      value={settings.export.dxf.layerName}
                      onChange={(e) =>
                        updateSection('export', {
                          dxf: { ...settings.export.dxf, layerName: e.target.value },
                        })
                      }
                      className="bg-[#1a1f2e] border-[#2a3142] text-white"
                    />
                  </SettingGroup>
                </div>
              </div>

              <Button
                onClick={() => resetSection('export')}
                variant="outline"
                size="sm"
                className="w-full border-[#2a3142] text-[#8b92a9] hover:bg-[#1a1f2e]"
              >
                <RotateCcw className="w-4 h-4 mr-2" />
                Resetear sección
              </Button>
            </div>
          </TabsContent>

          {/* TAB: Shortcuts */}
          <TabsContent value="shortcuts" className="space-y-6 mt-6">
            <div className="space-y-4">
              <div className="bg-[#1a1f2e] border border-[#2a3142] rounded-lg p-4">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#2a3142]">
                      <th className="text-left text-[#8b92a9] font-semibold py-2">Acción</th>
                      <th className="text-left text-[#8b92a9] font-semibold py-2">Atajo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {settings.shortcuts.map((shortcut) => (
                      <tr key={shortcut.id} className="border-b border-[#2a3142]">
                        <td className="py-2 text-white">{shortcut.name}</td>
                        <td className="py-2">
                          <code className="bg-[#0B0F19] px-2 py-1 rounded text-[#4a9eff] text-xs">
                            {shortcutToString(shortcut)}
                          </code>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Button
                onClick={() => resetSection('shortcuts')}
                variant="outline"
                size="sm"
                className="w-full border-[#2a3142] text-[#8b92a9] hover:bg-[#1a1f2e]"
              >
                <RotateCcw className="w-4 h-4 mr-2" />
                Resetear atajos
              </Button>
            </div>
          </TabsContent>
        </Tabs>

        {/* Footer Actions */}
        <div className="border-t border-[#1a1f2e] mt-6 pt-4 flex gap-2">
          {importMessage && (
            <div
              className={`flex-1 px-3 py-2 rounded text-sm ${
                importMessage.type === 'success'
                  ? 'bg-green-900/20 text-green-400'
                  : 'bg-red-900/20 text-red-400'
              }`}
            >
              {importMessage.text}
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleFileChange}
            className="hidden"
          />
          <Button
            onClick={handleImportClick}
            variant="outline"
            size="sm"
            className="border-[#2a3142] text-[#8b92a9] hover:bg-[#1a1f2e]"
          >
            <Upload className="w-4 h-4 mr-2" />
            Importar
          </Button>
          <Button
            onClick={downloadSettings}
            variant="outline"
            size="sm"
            className="border-[#2a3142] text-[#8b92a9] hover:bg-[#1a1f2e]"
          >
            <Download className="w-4 h-4 mr-2" />
            Exportar
          </Button>
          <Button
            onClick={resetAll}
            variant="outline"
            size="sm"
            className="border-[#2a3142] text-[#8b92a9] hover:bg-[#1a1f2e]"
          >
            <RotateCcw className="w-4 h-4 mr-2" />
            Resetear todo
          </Button>
          <Button
            onClick={() => onOpenChange(false)}
            size="sm"
            className="bg-[#4a9eff] hover:bg-[#3a8eef] text-white"
          >
            <Save className="w-4 h-4 mr-2" />
            Listo
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Componente auxiliar para agrupar labels + inputs
 */
interface SettingGroupProps {
  label: string;
  tooltip?: string;
  children: React.ReactNode;
}

function SettingGroup({ label, tooltip, children }: SettingGroupProps) {
  return (
    <TooltipProvider>
      <div className="space-y-2">
        <div className="flex items-center gap-1">
          <Label className="text-sm font-medium text-white">{label}</Label>
          {tooltip && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="text-xs text-[#8b92a9] cursor-help">ℹ</span>
              </TooltipTrigger>
              <TooltipContent className="bg-[#1a1f2e] border-[#2a3142] text-[#8b92a9]">
                {tooltip}
              </TooltipContent>
            </Tooltip>
          )}
        </div>
        {children}
      </div>
    </TooltipProvider>
  );
}
