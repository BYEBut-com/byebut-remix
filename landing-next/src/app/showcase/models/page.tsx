/**
 * 3D Model Showcase Page
 *
 * Demonstra la integración entre byebut-sculpt (generador 3D) y
 * React Three Fiber viewer (visualización web).
 */

'use client';

import React, { useState, Suspense } from 'react';
import { Model3DViewer, AssetPreviewCard } from '@/components/model3d/Model3DViewer';
import { Button } from '@/components/ui/button';

interface GeneratedModel {
  id: string;
  title: string;
  description: string;
  glbUrl: string;
  pngPreviewUrl?: string;
  spec: string;
  metadata: {
    unit: string;
    primitives: number | string;
    operations: number | string;
    renderTime: string;
  };
}

export default function ModelsShowcasePage() {
  const [models, setModels] = useState<GeneratedModel[]>([
    {
      id: 'gear-20t',
      title: 'Engranaje de 20 dientes',
      description:
        'Engranaje métrico module=2 generado por byebut-sculpt (en vivo vía /api/v1/assets/generate)',
      glbUrl: '/api/v1/assets/models/002f6755b2c1.glb',
      pngPreviewUrl: '/api/v1/assets/models/002f6755b2c1-preview.png',
      spec: 'units("mm")\ng = gear(20, module=2, h=8, bore=8)',
      metadata: {
        unit: 'mm',
        primitives: '1 (gear)',
        operations: '0',
        renderTime: '134ms',
      },
    },
    {
      id: 'bracket-assembly',
      title: 'Bracket Ajustable',
      description: 'Soporte mecánico con agujero de montaje (generado en vivo)',
      glbUrl: '/api/v1/assets/models/b437a8580ef4.glb',
      pngPreviewUrl: '/api/v1/assets/models/b437a8580ef4-preview.png',
      spec: `units("mm")
base = box(100, 50, 10)
arm = cyl(5, 80, z0=10)
hole = cyl(3.5, 15, z0=85)
part = base | add(arm) | cut(hole)`,
      metadata: {
        unit: 'mm',
        primitives: '3',
        operations: '2 (add, cut)',
        renderTime: '138ms',
      },
    },
    {
      id: 'cube-20mm',
      title: 'Cubo 20mm',
      description: 'Primitiva base generada por byebut-sculpt',
      glbUrl: '/api/v1/assets/models/b037da3c6189.glb',
      pngPreviewUrl: '/api/v1/assets/models/b037da3c6189-preview.png',
      spec: 'units("mm")\ncube = box(20, 20, 20)',
      metadata: {
        unit: 'mm',
        primitives: '1 (box)',
        operations: '0',
        renderTime: '163ms',
      },
    },
  ]);

  const [loading, setLoading] = useState(false);
  const [selectedModel, setSelectedModel] = useState<GeneratedModel | null>(models[0]);
  const [generating, setGenerating] = useState(false);

  const handleGenerateNew = async () => {
    setGenerating(true);
    try {
      const response = await fetch('/api/v1/assets/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: '3d_model',
          spec: 'sphere(0.5) | blend(cube(0.8), k=0.1) | export({path: "blob.glb"})',
          unit: 'mm',
          render: true,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const newModel: GeneratedModel = {
          id: `generated-${Date.now()}`,
          title: data.title || 'Generated Model',
          description: data.description || 'Generado por IA',
          glbUrl: data.glbUrl || '/api/v1/assets/temp/blob.glb',
          pngPreviewUrl: data.pngPreviewUrl,
          spec: data.spec,
          metadata: {
            unit: 'mm',
            primitives: '2',
            operations: '1 (blend)',
            renderTime: `${data.renderTime || 15}ms`,
          },
        };

        setModels((prev) => [newModel, ...prev]);
        setSelectedModel(newModel);
      }
    } catch (error) {
      console.error('Error generando modelo:', error);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f9fafb', padding: '40px 20px' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
        {/* Header */}
        <div style={{ marginBottom: '40px', textAlign: 'center' }}>
          <h1 style={{ fontSize: '32px', fontWeight: 'bold', margin: '0 0 12px 0' }}>
            3D Model Showcase
          </h1>
          <p style={{ color: '#666', margin: '0 0 24px 0' }}>
            Modelos generados por byebut-sculpt, visualizados con React Three Fiber
          </p>

          <Button
            onClick={handleGenerateNew}
            disabled={generating}
            style={{
              background: generating ? '#ccc' : '#667eea',
              color: 'white',
              padding: '10px 24px',
              borderRadius: '6px',
              border: 'none',
              cursor: generating ? 'not-allowed' : 'pointer',
              fontWeight: 'bold',
            }}
          >
            {generating ? 'Generando...' : '+ Generar Modelo Nuevo'}
          </Button>
        </div>

        {/* Main Layout: Viewer + Gallery */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '40px',
            marginBottom: '40px',
          }}
        >
          {/* Left: Large Viewer */}
          <div>
            <div
              style={{
                background: 'white',
                padding: '20px',
                borderRadius: '12px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
              }}
            >
              <h2 style={{ margin: '0 0 16px 0' }}>Visor 3D</h2>
              {selectedModel ? (
                <Suspense fallback={<div>Cargando visor...</div>}>
                  <Model3DViewer
                    url={selectedModel.glbUrl}
                    width={500}
                    height={500}
                    autoRotate={0.5}
                    debug={true}
                  />
                </Suspense>
              ) : (
                <div style={{ padding: '100px 20px', textAlign: 'center', color: '#999' }}>
                  Selecciona un modelo para visualizar
                </div>
              )}

              {selectedModel && (
                <div
                  style={{
                    marginTop: '20px',
                    padding: '16px',
                    background: '#f5f5f5',
                    borderRadius: '8px',
                  }}
                >
                  <h3 style={{ margin: '0 0 12px 0' }}>{selectedModel.title}</h3>
                  <p style={{ margin: '0 0 12px 0', color: '#666', fontSize: '14px' }}>
                    {selectedModel.description}
                  </p>
                  <div
                    style={{
                      fontSize: '12px',
                      color: '#999',
                      fontFamily: 'monospace',
                      background: 'white',
                      padding: '8px',
                      borderRadius: '4px',
                      marginBottom: '12px',
                      maxHeight: '100px',
                      overflow: 'auto',
                    }}
                  >
                    {selectedModel.spec}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    {Object.entries(selectedModel.metadata).map(([key, value]) => (
                      <div key={key} style={{ fontSize: '12px' }}>
                        <span style={{ color: '#666' }}>{key}:</span>
                        <br />
                        <span style={{ fontWeight: 'bold' }}>{value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Gallery */}
          <div>
            <h2 style={{ margin: '0 0 16px 0' }}>Galería de Modelos</h2>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                maxHeight: '600px',
                overflowY: 'auto',
              }}
            >
              {models.map((model) => (
                <div
                  key={model.id}
                  onClick={() => setSelectedModel(model)}
                  style={{
                    padding: '12px',
                    background: selectedModel?.id === model.id ? '#667eea' : 'white',
                    color: selectedModel?.id === model.id ? 'white' : 'black',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    border:
                      selectedModel?.id === model.id ? '2px solid #667eea' : '1px solid #e0e0e0',
                    transition: 'all 0.2s ease',
                  }}
                  onMouseEnter={(e) => {
                    if (selectedModel?.id !== model.id) {
                      (e.currentTarget as HTMLDivElement).style.background = '#f0f0f0';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (selectedModel?.id !== model.id) {
                      (e.currentTarget as HTMLDivElement).style.background = 'white';
                    }
                  }}
                >
                  <h4 style={{ margin: '0 0 4px 0' }}>{model.title}</h4>
                  <p style={{ margin: '0', fontSize: '12px', opacity: 0.8 }}>
                    {model.metadata.renderTime}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Export Options */}
        <div
          style={{
            background: 'white',
            padding: '24px',
            borderRadius: '12px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
          }}
        >
          <h2 style={{ margin: '0 0 16px 0' }}>Opciones de Exportación</h2>
          {selectedModel ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: '12px',
              }}
            >
              {[
                { format: '.glb', desc: 'Web (recomendado)' },
                { format: '.obj', desc: 'Wavefront OBJ' },
                { format: '.stl', desc: 'Impresión 3D' },
                { format: '.step', desc: 'CAD (STEP)' },
                { format: '.3mf', desc: 'Manufactura' },
                { format: '.png', desc: 'Preview' },
              ].map(({ format, desc }) => (
                <button
                  key={format}
                  onClick={() => {
                    console.log(`Exportando como ${format}`);
                    // Trigger download
                    const link = document.createElement('a');
                    link.href = selectedModel.glbUrl.replace('.glb', format);
                    link.download = `model${format}`;
                    link.click();
                  }}
                  style={{
                    padding: '12px',
                    background: '#f5f5f5',
                    border: '1px solid #ddd',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'all 0.2s ease',
                  }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.background = '#667eea';
                    (e.currentTarget as HTMLButtonElement).style.color = 'white';
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLButtonElement).style.background = '#f5f5f5';
                    (e.currentTarget as HTMLButtonElement).style.color = 'black';
                  }}
                >
                  <div style={{ fontWeight: 'bold' }}>{format}</div>
                  <div style={{ fontSize: '12px', opacity: 0.7 }}>{desc}</div>
                </button>
              ))}
            </div>
          ) : (
            <p style={{ color: '#999' }}>Selecciona un modelo para ver opciones de exportación</p>
          )}
        </div>
      </div>
    </div>
  );
}
