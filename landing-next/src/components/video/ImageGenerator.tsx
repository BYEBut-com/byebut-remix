'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Image as ImageIcon, Download, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface ImageGenerationRequest {
  prompt: string;
  format: 'square' | 'portrait' | 'landscape' | 'story';
  quality: 'standard' | 'hd';
  style_preset: 'natural' | 'vivid' | 'dramatic' | 'cinematic' | 'marketing';
  provider: 'openai' | 'auto';
}

interface GeneratedImage {
  id: string;
  prompt: string;
  format: string;
  quality: string;
  style_preset: string;
  provider: string;
  storage_url: string | null;
  metadata: {
    width?: number;
    height?: number;
    resolution?: string;
    aspect_ratio?: string;
    cost_usd?: number;
    generation_time_ms?: number;
  } | null;
  status: 'pending' | 'completed' | 'failed';
  created_at: string;
}

export default function ImageGenerator() {
  const [request, setRequest] = useState<ImageGenerationRequest>({
    prompt: '',
    format: 'square',
    quality: 'standard',
    style_preset: 'marketing',
    provider: 'auto',
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImages, setGeneratedImages] = useState<GeneratedImage[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Obtiene el token fresco de Supabase en el momento del request.
  // No usa estado de React para evitar tokens stale (problema común en HMR).
  const getFreshToken = async (): Promise<string | null> => {
    if (!supabase) return null;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token || null;
  };

  const handleGenerate = async () => {
    if (!request.prompt.trim()) {
      setError('Please enter a prompt');
      return;
    }

    const token = await getFreshToken();

    setIsGenerating(true);
    setError(null);

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch(`${apiUrl}/api/v1/video/image/generate`, {
        method: 'POST',
        headers,
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Tu sesión expiró o no está activa. Por favor, iniciá sesión.');
        }
        const errJson = await response.json().catch(() => null);
        throw new Error(errJson?.error || 'Error al generar la imagen');
      }

      const result = await response.json();
      setGeneratedImages([result, ...generatedImages]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al generar la imagen');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const token = await getFreshToken();
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      const response = await fetch(`${apiUrl}/api/v1/video/image/${id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token || ''}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to delete image');
      }

      setGeneratedImages(generatedImages.filter((img) => img.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete image');
    }
  };

  const handleDownload = (url: string) => {
    window.open(url, '_blank');
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ImageIcon className="w-5 h-5" />
            Marketing Image Generator
          </CardTitle>
          <CardDescription>Generate high-quality marketing images using AI</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium mb-2 block" htmlFor="prompt">
              Prompt
            </label>
            <Textarea
              id="prompt"
              name="prompt"
              placeholder="Describe the image you want to generate..."
              value={request.prompt}
              onChange={(e) => setRequest({ ...request, prompt: e.target.value })}
              rows={4}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="format" className="text-sm font-medium mb-2 block">
                Format
              </label>
              <Select
                value={request.format}
                onValueChange={(value: string) =>
                  setRequest({
                    ...request,
                    format: value as 'square' | 'portrait' | 'landscape' | 'story',
                  })
                }
              >
                <SelectTrigger id="format">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="square">Square (1:1)</SelectItem>
                  <SelectItem value="portrait">Portrait (9:16)</SelectItem>
                  <SelectItem value="landscape">Landscape (16:9)</SelectItem>
                  <SelectItem value="story">Story (9:16)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label htmlFor="quality" className="text-sm font-medium mb-2 block">
                Quality
              </label>
              <Select
                value={request.quality}
                onValueChange={(value: string) =>
                  setRequest({ ...request, quality: value as 'standard' | 'hd' })
                }
              >
                <SelectTrigger id="quality">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="standard">Standard</SelectItem>
                  <SelectItem value="hd">HD</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label htmlFor="style" className="text-sm font-medium mb-2 block">
                Style
              </label>
              <Select
                value={request.style_preset}
                onValueChange={(value: string) =>
                  setRequest({
                    ...request,
                    style_preset: value as
                      'natural' | 'vivid' | 'dramatic' | 'cinematic' | 'marketing',
                  })
                }
              >
                <SelectTrigger id="style">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="natural">Natural</SelectItem>
                  <SelectItem value="vivid">Vivid</SelectItem>
                  <SelectItem value="dramatic">Dramatic</SelectItem>
                  <SelectItem value="cinematic">Cinematic</SelectItem>
                  <SelectItem value="marketing">Marketing</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <label htmlFor="provider" className="text-sm font-medium mb-2 block">
              Provider
            </label>
            <Select
              value={request.provider}
              onValueChange={(value: string) =>
                setRequest({ ...request, provider: value as 'openai' | 'auto' })
              }
            >
              <SelectTrigger id="provider">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Auto (Recommended)</SelectItem>
                <SelectItem value="openai">OpenAI DALL-E 3</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
              {error}
            </div>
          )}

          <Button
            onClick={handleGenerate}
            disabled={isGenerating || !request.prompt.trim()}
            className="w-full"
          >
            {isGenerating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Generating...
              </>
            ) : (
              'Generate Image'
            )}
          </Button>
        </CardContent>
      </Card>

      {generatedImages.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Generated Images</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {generatedImages.map((image) => (
                <div key={image.id} className="border rounded-lg overflow-hidden">
                  {image.storage_url ? (
                    <img
                      src={image.storage_url}
                      alt={image.prompt}
                      className="w-full h-48 object-cover"
                    />
                  ) : (
                    <div className="w-full h-48 bg-gray-100 flex items-center justify-center">
                      <span className="text-gray-500">{image.status}</span>
                    </div>
                  )}
                  <div className="p-3 space-y-2">
                    <p className="text-sm line-clamp-2">{image.prompt}</p>
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span>
                        {image.format} • {image.quality}
                      </span>
                      <span>{image.provider}</span>
                    </div>
                    <div className="flex gap-2">
                      {image.storage_url && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDownload(image.storage_url!)}
                        >
                          <Download className="w-4 h-4 mr-1" />
                          Download
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => handleDelete(image.id)}>
                        <Trash2 className="w-4 h-4 mr-1" />
                        Delete
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
