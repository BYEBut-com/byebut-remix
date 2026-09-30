'use client';

/**
 * VideoComposer Component - Video editing with timeline
 * 
 * Features:
 * - Timeline-based editing (trim, split, merge)
 * - Basic transitions and effects
 * - Clip reordering via drag-drop
 * - Export as blob
 */

import React, { useState, useRef, useCallback } from 'react';
import {
  Trash2,
  Copy,
  ChevronUp,
  ChevronDown,
  Play,
  Pause,
  Download,
} from 'lucide-react';

interface VideoClip {
  id: string;
  name: string;
  startTime: number;
  endTime: number;
  duration: number;
  transition?: 'none' | 'fade' | 'slide' | 'wipe';
  effects?: string[];
}

interface VideoComposerProps {
  onExport?: (blob: Blob) => void;
  onPreviewChange?: (clips: VideoClip[]) => void;
  className?: string;
}

export const VideoComposer: React.FC<VideoComposerProps> = ({
  onExport,
  onPreviewChange,
  className = '',
}) => {
  // State
  const [clips, setClips] = useState<VideoClip[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackTime, setPlaybackTime] = useState(0);
  const [draggedClipId, setDraggedClipId] = useState<string | null>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Total duration of composed video
  const totalDuration = clips.reduce((sum, clip) => sum + clip.duration, 0);

  // Handle file upload (add clip)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const newClip: VideoClip = {
        id: Date.now().toString(),
        name: file.name.replace(/\.[^.]*$/, ''),
        startTime: 0,
        endTime: Math.min(file.size / 1024 / 1024 * 10, 60), // Rough estimate
        duration: Math.min(file.size / 1024 / 1024 * 10, 60),
        transition: 'none',
        effects: [],
      };
      setClips([...clips, newClip]);
      onPreviewChange?.([...clips, newClip]);
    };
    reader.readAsArrayBuffer(file);
  };

  // Delete clip
  const deleteClip = (clipId: string) => {
    const newClips = clips.filter(c => c.id !== clipId);
    setClips(newClips);
    if (selectedClipId === clipId) {
      setSelectedClipId(null);
    }
    onPreviewChange?.(newClips);
  };

  // Duplicate clip
  const duplicateClip = (clipId: string) => {
    const original = clips.find(c => c.id === clipId);
    if (!original) return;

    const duplicate: VideoClip = {
      ...original,
      id: Date.now().toString(),
      name: `${original.name} (copy)`,
    };
    const newClips = [...clips, duplicate];
    setClips(newClips);
    onPreviewChange?.(newClips);
  };

  // Move clip up/down in timeline
  const moveClip = (clipId: string, direction: 'up' | 'down') => {
    const index = clips.findIndex(c => c.id === clipId);
    if (index === -1) return;

    if (direction === 'up' && index > 0) {
      const newClips = [...clips];
      [newClips[index], newClips[index - 1]] = [newClips[index - 1], newClips[index]];
      setClips(newClips);
      onPreviewChange?.(newClips);
    } else if (direction === 'down' && index < clips.length - 1) {
      const newClips = [...clips];
      [newClips[index], newClips[index + 1]] = [newClips[index + 1], newClips[index]];
      setClips(newClips);
      onPreviewChange?.(newClips);
    }
  };

  // Trim clip
  const trimClip = (clipId: string, newStart: number, newEnd: number) => {
    setClips(
      clips.map(clip =>
        clip.id === clipId
          ? {
              ...clip,
              startTime: newStart,
              endTime: newEnd,
              duration: newEnd - newStart,
            }
          : clip
      )
    );
  };

  // Add transition to clip
  const addTransition = (
    clipId: string,
    transition: 'none' | 'fade' | 'slide' | 'wipe'
  ) => {
    setClips(
      clips.map(clip =>
        clip.id === clipId ? { ...clip, transition } : clip
      )
    );
  };

  // Add effect to clip
  const addEffect = (clipId: string, effect: string) => {
    setClips(
      clips.map(clip => {
        if (clip.id === clipId) {
          const effects = clip.effects || [];
          return effects.includes(effect)
            ? { ...clip, effects: effects.filter(e => e !== effect) }
            : { ...clip, effects: [...effects, effect] };
        }
        return clip;
      })
    );
  };

  // Export composition as blob
  const handleExport = useCallback(async () => {
    if (clips.length === 0) {
      alert('Add at least one video clip to export');
      return;
    }

    try {
      // Simulate export (in real app, would use FFmpeg or similar)
      const metadata = {
        clips: clips.map(c => ({
          name: c.name,
          duration: c.duration,
          transition: c.transition,
          effects: c.effects,
        })),
        totalDuration,
        timestamp: new Date().toISOString(),
      };

      const blob = new Blob([JSON.stringify(metadata, null, 2)], {
        type: 'application/json',
      });

      onExport?.(blob);
      alert('Export prepared (composition metadata)');
    } catch (error) {
      console.error('Export error:', error);
      alert('Failed to export composition');
    }
  }, [clips, totalDuration, onExport]);

  // Drag handlers
  const handleDragStart = (clipId: string) => {
    setDraggedClipId(clipId);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (targetClipId: string) => {
    if (!draggedClipId || draggedClipId === targetClipId) {
      setDraggedClipId(null);
      return;
    }

    const sourceIndex = clips.findIndex(c => c.id === draggedClipId);
    const targetIndex = clips.findIndex(c => c.id === targetClipId);

    if (sourceIndex > -1 && targetIndex > -1) {
      const newClips = [...clips];
      [newClips[sourceIndex], newClips[targetIndex]] = [
        newClips[targetIndex],
        newClips[sourceIndex],
      ];
      setClips(newClips);
      onPreviewChange?.(newClips);
    }

    setDraggedClipId(null);
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className={`bg-white rounded-lg shadow p-6 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-gray-900">Video Composer</h2>
        <button
          onClick={handleExport}
          disabled={clips.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
        >
          <Download className="w-4 h-4" />
          Export Composition
        </button>
      </div>

      {/* Upload Section */}
      <div className="mb-6">
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          onChange={handleFileUpload}
          className="hidden"
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-full px-4 py-3 border-2 border-dashed border-gray-300 rounded-lg text-gray-600 hover:border-blue-500 hover:text-blue-600 transition-colors font-medium"
        >
          + Add Video Clip
        </button>
      </div>

      {/* Clips List */}
      <div className="space-y-2 mb-6">
        {clips.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            No clips yet. Add a video to get started.
          </div>
        ) : (
          clips.map((clip, index) => (
            <div
              key={clip.id}
              draggable
              onDragStart={() => handleDragStart(clip.id)}
              onDragOver={handleDragOver}
              onDrop={() => handleDrop(clip.id)}
              onClick={() => setSelectedClipId(clip.id)}
              className={`p-4 border rounded-lg cursor-move transition-colors ${
                selectedClipId === clip.id
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-200 bg-white hover:border-gray-300'
              } ${draggedClipId === clip.id ? 'opacity-50' : ''}`}
            >
              {/* Clip Header */}
              <div className="flex items-start justify-between mb-3">
                <div className="flex-1">
                  <h3 className="font-semibold text-gray-900">{clip.name}</h3>
                  <p className="text-sm text-gray-500">
                    Duration: {formatTime(clip.duration)} | Transition: {clip.transition || 'none'}
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-1 ml-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      moveClip(clip.id, 'up');
                    }}
                    disabled={index === 0}
                    className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30 transition-colors"
                    title="Move up"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      moveClip(clip.id, 'down');
                    }}
                    disabled={index === clips.length - 1}
                    className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30 transition-colors"
                    title="Move down"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicateClip(clip.id);
                    }}
                    className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
                    title="Duplicate"
                  >
                    <Copy className="w-4 h-4" />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteClip(clip.id);
                    }}
                    className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Trim Controls */}
              {selectedClipId === clip.id && (
                <div className="mb-3 p-3 bg-gray-50 rounded border border-gray-200">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Trim (start - end)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      max={clip.endTime}
                      value={clip.startTime}
                      onChange={(e) =>
                        trimClip(clip.id, parseFloat(e.target.value), clip.endTime)
                      }
                      className="w-20 px-2 py-1 border border-gray-300 rounded text-sm"
                      placeholder="Start"
                    />
                    <span className="text-gray-500">-</span>
                    <input
                      type="number"
                      min={clip.startTime}
                      max={clip.duration * 2}
                      value={clip.endTime}
                      onChange={(e) =>
                        trimClip(clip.id, clip.startTime, parseFloat(e.target.value))
                      }
                      className="w-20 px-2 py-1 border border-gray-300 rounded text-sm"
                      placeholder="End"
                    />
                    <span className="text-sm text-gray-500 ml-auto">
                      {formatTime(clip.endTime - clip.startTime)}
                    </span>
                  </div>
                </div>
              )}

              {/* Transition Selector */}
              {selectedClipId === clip.id && (
                <div className="mb-3 p-3 bg-gray-50 rounded border border-gray-200">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Transition
                  </label>
                  <div className="flex gap-2">
                    {(['none', 'fade', 'slide', 'wipe'] as const).map(t => (
                      <button
                        key={t}
                        onClick={() => addTransition(clip.id, t)}
                        className={`px-3 py-1 text-sm rounded border transition-colors ${
                          clip.transition === t
                            ? 'border-blue-500 bg-blue-50 text-blue-700'
                            : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Effects */}
              {selectedClipId === clip.id && (
                <div className="p-3 bg-gray-50 rounded border border-gray-200">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Effects
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {['grayscale', 'sepia', 'blur', 'brighten'].map(effect => (
                      <button
                        key={effect}
                        onClick={() => addEffect(clip.id, effect)}
                        className={`px-3 py-1 text-sm rounded border transition-colors ${
                          clip.effects?.includes(effect)
                            ? 'border-green-500 bg-green-50 text-green-700'
                            : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
                        }`}
                      >
                        {effect}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Timeline Summary */}
      {clips.length > 0 && (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700">
              Total Duration: {formatTime(totalDuration)}
            </span>
            <span className="text-sm text-gray-600">
              {clips.length} clip{clips.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export default VideoComposer;
