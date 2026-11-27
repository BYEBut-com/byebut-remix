/**
 * Video Studio - Main Page
 * Tabbed interface with Video Library, Composer, and Scheduler
 */

'use client';

import React, { useState, useEffect } from 'react';
import { Play, Edit, Clock, Image as ImageIcon, Video, Loader2, Sparkles } from 'lucide-react';
import {
  VideoPlayer,
  ScheduledVideoUploader,
  VideoSearch,
  OptimizedThumbnail,
  VideoComposerAdvanced,
} from '@/components/video';
import ImageGenerator from '@/components/video/ImageGenerator';
import { Header } from '@/components/sections/Header';

type TabName = 'library' | 'composer' | 'scheduler' | 'image-generator' | 'video-generator';

export default function VideoStudioPage() {
  const [activeTab, setActiveTab] = useState<TabName>('library');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Simulate loading delay
    const timer = setTimeout(() => setIsLoading(false), 500);
    return () => clearTimeout(timer);
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-900 to-gray-800 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-white border-t-transparent" />
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <Header />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Video Studio</h1>
          <p className="text-gray-600">
            Create, edit, and schedule your video content with professional tools
          </p>
        </div>

        {/* Tabs Navigation */}
        <div className="mb-6 bg-white rounded-lg shadow">
          <div className="flex border-b border-gray-200">
            {/* Library Tab */}
            <button
              onClick={() => setActiveTab('library')}
              className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 font-medium transition-colors ${
                activeTab === 'library'
                  ? 'text-blue-600 border-b-2 border-blue-600'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Play className="w-5 h-5" />
              Video Library
            </button>

            {/* Composer Tab */}
            <button
              onClick={() => setActiveTab('composer')}
              className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 font-medium transition-colors ${
                activeTab === 'composer'
                  ? 'text-blue-600 border-b-2 border-blue-600'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Edit className="w-5 h-5" />
              Video Composer
            </button>

            {/* Scheduler Tab */}
            <button
              onClick={() => setActiveTab('scheduler')}
              className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 font-medium transition-colors ${
                activeTab === 'scheduler'
                  ? 'text-blue-600 border-b-2 border-blue-600'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Clock className="w-5 h-5" />
              Schedule Publishing
            </button>

            <button
              onClick={() => setActiveTab('image-generator')}
              className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 font-medium transition-colors ${
                activeTab === 'image-generator'
                  ? 'text-blue-600 border-b-2 border-blue-600'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <ImageIcon className="w-5 h-5" />
              Image Generator
            </button>

            {/* Video Generator Tab */}
            <button
              onClick={() => setActiveTab('video-generator')}
              className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 font-medium transition-colors ${
                activeTab === 'video-generator'
                  ? 'text-purple-600 border-b-2 border-purple-600'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Video className="w-5 h-5" />
              Video Generator
            </button>
          </div>
        </div>

        {/* Tab Content */}
        <div className="space-y-6">
          {/* Library Tab */}
          {activeTab === 'library' && (
            <div>
              <LibraryTabContent />
            </div>
          )}

          {/* Composer Tab */}
          {activeTab === 'composer' && (
            <div>
              <ComposerTabContent />
            </div>
          )}

          {/* Scheduler Tab */}
          {activeTab === 'scheduler' && (
            <div>
              <SchedulerTabContent />
            </div>
          )}

          {/* Image Generator Tab */}
          {activeTab === 'image-generator' && (
            <div>
              <ImageGeneratorTabContent />
            </div>
          )}

          {/* Video Generator Tab */}
          {activeTab === 'video-generator' && (
            <div>
              <VideoGeneratorTabContent />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

/**
 * Library Tab Content
 */
function LibraryTabContent() {
  // Mock gallery data
  const mockGalleryItems = [
    {
      id: '1',
      title: 'Beach Sunset',
      imageUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=400&h=300&fit=crop',
      date: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
      tags: ['nature', 'outdoor'],
      videoId: 'vid-1',
      status: 'published',
    },
    {
      id: '2',
      title: 'Mountain View',
      imageUrl: 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=400&h=300&fit=crop',
      date: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      tags: ['landscape', 'mountain'],
      videoId: 'vid-2',
      status: 'scheduled',
    },
    {
      id: '3',
      title: 'City Lights',
      imageUrl: 'https://images.unsplash.com/photo-1480714378408-67cf0d13bc1b?w=400&h=300&fit=crop',
      date: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
      tags: ['urban', 'night'],
      videoId: 'vid-3',
      status: 'published',
    },
    {
      id: '4',
      title: 'Forest Path',
      imageUrl: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=400&h=300&fit=crop',
      date: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      tags: ['nature', 'forest'],
      videoId: 'vid-4',
      status: 'draft',
    },
  ];

  type GalleryItem = {
    id: string;
    title: string;
    imageUrl: string;
    date: Date;
    tags?: string[];
    videoId?: string;
    status?: string;
  };

  const [selectedItem, setSelectedItem] = useState<GalleryItem>(mockGalleryItems[0]);
  const [filters, setFilters] = useState({ query: '' });

  // Filtrar videos basado en búsqueda
  const filteredItems = mockGalleryItems.filter((item) => {
    if (filters.query && !item.title.toLowerCase().includes(filters.query.toLowerCase())) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Search and Filters */}
      <VideoSearch
        onSearch={(newFilters) => setFilters(newFilters)}
        onClear={() => setFilters({ query: '' })}
      />

      {/* Video and Gallery */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Video Player */}
        <div className="lg:col-span-2">
          <div className="bg-black rounded-lg overflow-hidden shadow-lg">
            <VideoPlayer
              src="https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/1080/Big_Buck_Bunny_1080_10s_1MB.mp4"
              title={selectedItem.title}
              thumbnail={selectedItem.imageUrl}
              metadata={{
                duration_seconds: 10,
                resolution: '1920x1080',
                bitrate_kbps: 8000,
              }}
            />
          </div>
        </div>

        {/* Gallery Sidebar with Optimized Thumbnails */}
        <div>
          <h3 className="text-sm font-semibold text-gray-700 mb-3">Videos</h3>
          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {filteredItems.length === 0 ? (
              <div className="text-center text-gray-500 py-8">No se encontraron videos</div>
            ) : (
              filteredItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedItem(item)}
                  className={`rounded-lg overflow-hidden transition-all ${
                    selectedItem.id === item.id
                      ? 'ring-2 ring-blue-500 shadow-lg'
                      : 'hover:shadow-md'
                  }`}
                >
                  <OptimizedThumbnail
                    src={item.imageUrl}
                    alt={item.title}
                    width={300}
                    height={225}
                    className="h-32 w-full cursor-pointer hover:opacity-90"
                    onClick={() => setSelectedItem(item)}
                  />
                  <div className="p-2 bg-white">
                    <p className="text-xs font-medium text-gray-900 truncate">{item.title}</p>
                    <p className="text-xs text-gray-500">{item.status || 'Sin estado'}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Composer Tab Content
 */
function ComposerTabContent() {
  return (
    <div className="bg-white rounded-lg shadow-lg p-6">
      <h2 className="text-2xl font-bold text-gray-900 mb-6">Editor Avanzado</h2>
      <VideoComposerAdvanced />
    </div>
  );
}

/**
 * Scheduler Tab Content
 */
function SchedulerTabContent() {
  return (
    <div>
      <ScheduledVideoUploader
        onUpload={(video) => {
          // Handle video upload
        }}
        onSchedule={(video, scheduledAt) => {
          // Handle video scheduling
        }}
      />
    </div>
  );
}

/**
 * Image Generator Tab Content
 */
function ImageGeneratorTabContent() {
  return (
    <div>
      <ImageGenerator />
    </div>
  );
}

/**
 * Video Generator Tab Content
 * UI para generar videos con prompt de texto.
 * Llama al Rust Sidecar a través del backend Express.
 */
function VideoGeneratorTabContent() {
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState<'cinematic' | 'animated' | 'documentary' | 'social'>(
    'cinematic'
  );
  const [duration, setDuration] = useState<'5s' | '10s' | '15s' | '30s'>('10s');
  const [isGenerating, setIsGenerating] = useState(false);
  const [result, setResult] = useState<{ message: string; job_id?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      setError('Escribí un prompt para el video.');
      return;
    }
    setIsGenerating(true);
    setError(null);
    setResult(null);

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      // Obtener token fresco de Supabase (sesión del cliente ya instanciado)
      const sbModule = await import('@/lib/supabase');
      const sb = sbModule.supabase;
      const token = sb ? (await sb.auth.getSession()).data.session?.access_token : null;

      const response = await fetch(`${apiUrl}/api/v1/video/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ prompt, style, duration }),
      });

      if (!response.ok) {
        // Error honesto según status — nunca reportar éxito simulado
        // (audit 2026-11-27: antes devolvía "✅ Video encolado (simulado)"
        // ante 401/404/405, un éxito falso).
        if (response.status === 401 || response.status === 403) {
          setError(
            'Tu sesión expiró o no tenés permisos. Iniciá sesión de nuevo e intentá otra vez.'
          );
          return;
        }
        if (response.status === 404 || response.status === 405) {
          setError(
            `El endpoint de generación de video no está disponible todavía (HTTP ${response.status}). El motor de video aún no está conectado en este entorno.`
          );
          return;
        }
        throw new Error(`Error ${response.status}: ${await response.text()}`);
      }

      const data = await response.json();
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido al generar el video.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-lg p-8 space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-2">
        <div className="p-2 bg-purple-100 rounded-lg">
          <Video className="w-6 h-6 text-purple-600" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Video Generator AI</h2>
          <p className="text-sm text-gray-500">
            Describe el video que querés crear y el motor lo genera automáticamente.
          </p>
        </div>
      </div>

      {/* Prompt */}
      <div>
        <label htmlFor="video-prompt" className="block text-sm font-semibold text-gray-700 mb-2">
          Prompt del video *
        </label>
        <textarea
          id="video-prompt"
          rows={5}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ej: Un time-lapse de la ciudad de Buenos Aires al amanecer, con el obelisco en primer plano, estilo cinemático..."
          className="w-full border border-gray-300 rounded-lg p-4 text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none transition-shadow"
        />
      </div>

      {/* Options */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="video-style" className="block text-sm font-semibold text-gray-700 mb-2">
            Estilo
          </label>
          <select
            id="video-style"
            value={style}
            onChange={(e) => setStyle(e.target.value as any)}
            className="w-full border border-gray-300 rounded-lg p-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="cinematic">Cinemático</option>
            <option value="animated">Animado</option>
            <option value="documentary">Documental</option>
            <option value="social">Social Media</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="video-duration"
            className="block text-sm font-semibold text-gray-700 mb-2"
          >
            Duración
          </label>
          <select
            id="video-duration"
            value={duration}
            onChange={(e) => setDuration(e.target.value as any)}
            className="w-full border border-gray-300 rounded-lg p-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="5s">5 segundos</option>
            <option value="10s">10 segundos</option>
            <option value="15s">15 segundos</option>
            <option value="30s">30 segundos</option>
          </select>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Result */}
      {result && (
        <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-4 rounded-lg">
          <p className="font-medium">{result.message}</p>
          {result.job_id && (
            <p className="text-sm text-green-600 mt-1">
              Job ID: <code className="bg-green-100 px-1 rounded">{result.job_id}</code>
            </p>
          )}
        </div>
      )}

      {/* Button */}
      <button
        onClick={handleGenerate}
        disabled={isGenerating || !prompt.trim()}
        className="w-full flex items-center justify-center gap-3 py-4 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:from-gray-300 disabled:to-gray-400 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all shadow-lg hover:shadow-xl"
      >
        {isGenerating ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" /> Generando video...
          </>
        ) : (
          <>
            <Sparkles className="w-5 h-5" /> Generar Video
          </>
        )}
      </button>
    </div>
  );
}
