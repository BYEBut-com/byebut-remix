'use client';

import { useState, lazy, Suspense } from 'react';
import {
  NeuralMediaStudioPanelProps,
  ImageGenerationState,
  VideoGenerationState,
  BatchGenerationState,
  QualityCheckState,
  TemplatesState,
} from './types';

// Lazy load tabs
const ImageGenerator = lazy(() => import('./ImageGenerator'));
const VideoGenerator = lazy(() => import('./VideoGenerator'));
const BatchTab = lazy(() => import('./BatchTab'));
const MediaGallery = lazy(() => import('./MediaGallery'));
const TemplatesTab = lazy(() => import('./TemplatesTab'));
// Fase 2: Timeline Multi-Track + Motion Brush
const TimelineTab = lazy(() => import('./TimelineTab'));
// GIF Generator (2026-10-29)
const GifGenerator = lazy(() => import('./GifGenerator'));

// Tab definitions
const TABS = [
  { id: 'image' as const, label: 'Image Generator' },
  { id: 'video' as const, label: 'Video Generator' },
  { id: 'batch' as const, label: 'Batch Generation' },
  { id: 'gallery' as const, label: 'Media Gallery' },
  { id: 'templates' as const, label: 'Brand Templates' },
  { id: 'timeline' as const, label: '🎬 Timeline' },
  { id: 'gif' as const, label: '🎞️ GIF Generator' },
] as const;

// Default states
const DEFAULT_IMAGE_STATE = {
  prompt: '',
  model: 'dall-e-3' as const,
  width: 1024,
  height: 1024,
  quality: 'standard' as const,
  style: 'natural' as const,
  seed: 0,
  use_cache: true,
  isLoading: false,
};

const DEFAULT_VIDEO_STATE = {
  prompt: '',
  duration_seconds: 4,
  fps: 30,
  width: 1024,
  height: 576,
  model: 'gemini-2.0-flash-exp' as const,
  seed: 0,
  use_cache: true,
  isLoading: false,
};

const DEFAULT_BATCH_STATE = {
  prompt: '',
  count: 4,
  model: 'dall-e-3' as const,
  width: 1024,
  height: 1024,
  quality: 'standard' as const,
  isLoading: false,
};

const DEFAULT_QUALITY_STATE = {
  image_url: '',
  metrics: {
    sharpness: true,
    color_balance: true,
    composition_score: true,
    brightness: true,
    contrast: true,
  },
  isLoading: false,
};

const DEFAULT_TEMPLATES_STATE = {
  templates: [],
  isLoading: false,
};

export function NeuralMediaStudioPanel({ className = '' }: NeuralMediaStudioPanelProps) {
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]['id']>('image');

  // Timeline tab needs full height — hide default padding when active
  const isTimelineTab = activeTab === 'timeline';

  const [imageState, setImageState] = useState<ImageGenerationState>(DEFAULT_IMAGE_STATE);
  const [videoState, setVideoState] = useState<VideoGenerationState>(DEFAULT_VIDEO_STATE);
  const [batchState, setBatchState] = useState<BatchGenerationState>(DEFAULT_BATCH_STATE);
  const [qualityState, setQualityState] = useState<QualityCheckState>(DEFAULT_QUALITY_STATE);
  const [templatesState, setTemplatesState] = useState<TemplatesState>(DEFAULT_TEMPLATES_STATE);

  const handleImageChange = (updates: Partial<ImageGenerationState>) => {
    setImageState((prev) => ({ ...prev, ...updates }));
  };

  const handleVideoChange = (updates: Partial<VideoGenerationState>) => {
    setVideoState((prev) => ({ ...prev, ...updates }));
  };

  const handleBatchChange = (updates: Partial<BatchGenerationState>) => {
    setBatchState((prev) => ({ ...prev, ...updates }));
  };

  const handleQualityChange = (updates: Partial<QualityCheckState>) => {
    setQualityState((prev) => ({ ...prev, ...updates }));
  };

  const handleGenerateImage = async () => {
    setImageState((prev) => ({ ...prev, isLoading: true, error: undefined }));
    try {
      const response = await fetch('/api/v1/media/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: imageState.prompt,
          model: imageState.model,
          width: imageState.width,
          height: imageState.height,
          quality: imageState.quality,
          style: imageState.style,
          seed: imageState.seed || undefined,
          use_cache: imageState.use_cache,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Generation failed');
      }

      setImageState((prev) => ({ ...prev, isLoading: false, result: data }));
    } catch (error: any) {
      setImageState((prev) => ({
        ...prev,
        isLoading: false,
        error: error.message || 'Generation failed',
      }));
    }
  };

  const handleGenerateVideo = async () => {
    setVideoState((prev) => ({ ...prev, isLoading: true, error: undefined }));
    try {
      const response = await fetch('/api/v1/media/generate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: videoState.prompt,
          duration_seconds: videoState.duration_seconds,
          fps: videoState.fps,
          width: videoState.width,
          height: videoState.height,
          model: videoState.model,
          seed: videoState.seed || undefined,
          use_cache: videoState.use_cache,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Video generation failed');
      }

      setVideoState((prev) => ({ ...prev, isLoading: false, result: data }));
    } catch (error: any) {
      setVideoState((prev) => ({
        ...prev,
        isLoading: false,
        error: error.message || 'Video generation failed',
      }));
    }
  };

  const handleBatchGenerate = async () => {
    setBatchState((prev) => ({ ...prev, isLoading: true, error: undefined }));
    try {
      const response = await fetch('/api/v1/media/batch-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: batchState.prompt,
          count: batchState.count,
          model: batchState.model,
          width: batchState.width,
          height: batchState.height,
          quality: batchState.quality,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Batch generation failed');
      }

      setBatchState((prev) => ({ ...prev, isLoading: false, result: data }));
    } catch (error: any) {
      setBatchState((prev) => ({
        ...prev,
        isLoading: false,
        error: error.message || 'Batch generation failed',
      }));
    }
  };

  const handleQualityCheck = async () => {
    setQualityState((prev) => ({ ...prev, isLoading: true, error: undefined }));
    try {
      const response = await fetch('/api/v1/media/quality-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_url: qualityState.image_url,
          metrics: Object.entries(qualityState.metrics)
            .filter(([_, enabled]) => enabled)
            .map(([metric]) => metric),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Quality check failed');
      }

      setQualityState((prev) => ({ ...prev, isLoading: false, result: data }));
    } catch (error: any) {
      setQualityState((prev) => ({
        ...prev,
        isLoading: false,
        error: error.message || 'Quality check failed',
      }));
    }
  };

  const handleRefreshTemplates = async () => {
    setTemplatesState((prev) => ({ ...prev, isLoading: true, error: undefined }));
    try {
      const response = await fetch('/api/v1/media/templates');
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to load templates');
      }

      setTemplatesState((prev) => ({ ...prev, isLoading: false, templates: data.templates }));
    } catch (error: any) {
      setTemplatesState((prev) => ({
        ...prev,
        isLoading: false,
        error: error.message || 'Failed to load templates',
      }));
    }
  };

  return (
    <div className={`flex h-full flex-col ${className}`}>
      {/* Header */}
      <div className="border-b border-slate-800 px-6 py-4">
        <h2 className="text-2xl font-semibold text-slate-100">Neural Media Studio</h2>
        <p className="mt-1 text-sm text-slate-400">
          Generación Multimodal Integrada: Imágenes, Videos y Templates
        </p>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-800 px-6">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`
              px-4 py-3 text-sm font-medium transition-colors
              ${
                activeTab === tab.id
                  ? 'border-b-2 border-blue-500 text-blue-400'
                  : 'text-slate-400 hover:text-slate-200 hover:border-slate-600'
              }
            `}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className={`flex-1 overflow-auto ${isTimelineTab ? 'p-0' : 'p-6'}`}>
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center">
              <div className="flex flex-col items-center">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-700 border-t-blue-500"></div>
                <span className="mt-4 text-sm text-slate-400">Cargando panel...</span>
              </div>
            </div>
          }
        >
          {activeTab === 'image' && (
            <ImageGenerator
              state={imageState}
              onChange={handleImageChange}
              onGenerate={handleGenerateImage}
            />
          )}
          {activeTab === 'video' && (
            <VideoGenerator
              state={videoState}
              onChange={handleVideoChange}
              onGenerate={handleGenerateVideo}
            />
          )}
          {activeTab === 'batch' && (
            <BatchTab
              state={batchState}
              onChange={handleBatchChange}
              onGenerate={handleBatchGenerate}
            />
          )}
          {activeTab === 'gallery' && <MediaGallery images={[]} />}
          {activeTab === 'templates' && (
            <TemplatesTab
              state={templatesState}
              onSelectTemplate={() => {}}
              onRefresh={handleRefreshTemplates}
            />
          )}
          {activeTab === 'timeline' && <TimelineTab />}
          {activeTab === 'gif' && <GifGenerator />}
        </Suspense>
      </div>
    </div>
  );
}

export default NeuralMediaStudioPanel;
