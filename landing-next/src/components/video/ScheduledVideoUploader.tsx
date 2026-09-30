'use client';

/**
 * ScheduledVideoUploader Component - Upload with scheduled publishing
 * 
 * Features:
 * - Video file upload
 * - Metadata entry (title, description, thumbnail)
 * - Scheduled publication date/time
 * - Status tracking (pending, uploading, published, failed)
 * - Live preview before scheduling
 */

import React, { useState, useRef } from 'react';
import {
  Upload,
  Calendar,
  Clock,
  FileVideo,
  AlertCircle,
  CheckCircle,
  Loader,
  X,
} from 'lucide-react';

interface UploadMetadata {
  title: string;
  description: string;
  thumbnail?: File;
}

interface ScheduledVideo {
  id: string;
  title: string;
  status: 'pending' | 'uploading' | 'published' | 'failed' | 'scheduled';
  scheduledAt?: Date;
  uploadedAt: Date;
  fileSize: number;
  errorMessage?: string;
}

interface ScheduledVideoUploaderProps {
  onUpload?: (video: ScheduledVideo) => void;
  onSchedule?: (video: ScheduledVideo, scheduledAt: Date) => void;
  className?: string;
}

export const ScheduledVideoUploader: React.FC<ScheduledVideoUploaderProps> = ({
  onUpload,
  onSchedule,
  className = '',
}) => {
  // State: Upload
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [metadata, setMetadata] = useState<UploadMetadata>({
    title: '',
    description: '',
  });
  const [thumbnailPreview, setThumbnailPreview] = useState<string | null>(null);

  // State: Scheduling
  const [scheduledDate, setScheduledDate] = useState<string>('');
  const [scheduledTime, setScheduledTime] = useState<string>('');

  // State: Upload progress
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // State: Scheduled videos list
  const [scheduledVideos, setScheduledVideos] = useState<ScheduledVideo[]>([]);

  // Refs
  const videoInputRef = useRef<HTMLInputElement>(null);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);

  // Handle video file selection
  const handleVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('video/')) {
      setErrorMessage('Please select a valid video file');
      return;
    }

    if (file.size > 5 * 1024 * 1024 * 1024) { // 5GB limit
      setErrorMessage('Video file must be less than 5GB');
      return;
    }

    setVideoFile(file);
    setErrorMessage(null);
    setUploadStatus('idle');
  };

  // Handle thumbnail selection
  const handleThumbnailSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMessage('Please select a valid image file');
      return;
    }

    setMetadata({ ...metadata, thumbnail: file });

    const reader = new FileReader();
    reader.onload = (event) => {
      setThumbnailPreview(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Validate metadata
  const validateMetadata = (): boolean => {
    if (!videoFile) {
      setErrorMessage('Please select a video file');
      return false;
    }
    if (!metadata.title.trim()) {
      setErrorMessage('Please enter a video title');
      return false;
    }
    return true;
  };

  // Simulate upload with progress
  const simulateUpload = async (): Promise<boolean> => {
    setIsUploading(true);
    setUploadStatus('idle');
    setUploadProgress(0);

    return new Promise((resolve) => {
      let progress = 0;
      const interval = setInterval(() => {
        progress += Math.random() * 30;
        if (progress > 100) {
          progress = 100;
          clearInterval(interval);
          setUploadProgress(100);
          setUploadStatus('success');
          setIsUploading(false);
          resolve(true);
        } else {
          setUploadProgress(progress);
        }
      }, 500);

      // Simulate random failure (10% chance)
      setTimeout(() => {
        if (Math.random() < 0.1) {
          clearInterval(interval);
          setUploadStatus('error');
          setErrorMessage('Upload failed: Network error');
          setIsUploading(false);
          resolve(false);
        }
      }, 3000);
    });
  };

  // Handle upload
  const handleUpload = async () => {
    if (!validateMetadata()) {
      return;
    }

    const success = await simulateUpload();

    if (success) {
      const newVideo: ScheduledVideo = {
        id: Date.now().toString(),
        title: metadata.title,
        status: 'pending',
        uploadedAt: new Date(),
        fileSize: videoFile!.size,
      };

      onUpload?.(newVideo);
    }
  };

  // Handle scheduling
  const handleSchedule = () => {
    if (!scheduledDate || !scheduledTime) {
      setErrorMessage('Please select both date and time');
      return;
    }

    const [hours, minutes] = scheduledTime.split(':');
    const scheduledDateTime = new Date(scheduledDate);
    scheduledDateTime.setHours(parseInt(hours), parseInt(minutes));

    if (scheduledDateTime <= new Date()) {
      setErrorMessage('Scheduled time must be in the future');
      return;
    }

    const newVideo: ScheduledVideo = {
      id: Date.now().toString(),
      title: metadata.title,
      status: 'scheduled',
      scheduledAt: scheduledDateTime,
      uploadedAt: new Date(),
      fileSize: videoFile?.size || 0,
    };

    setScheduledVideos([...scheduledVideos, newVideo]);
    onSchedule?.(newVideo, scheduledDateTime);

    // Reset form
    resetForm();
  };

  // Reset form
  const resetForm = () => {
    setVideoFile(null);
    setMetadata({ title: '', description: '' });
    setThumbnailPreview(null);
    setScheduledDate('');
    setScheduledTime('');
    setUploadProgress(0);
    setUploadStatus('idle');
    setErrorMessage(null);
    if (videoInputRef.current) videoInputRef.current.value = '';
    if (thumbnailInputRef.current) thumbnailInputRef.current.value = '';
  };

  // Delete scheduled video
  const deleteScheduledVideo = (id: string) => {
    setScheduledVideos(scheduledVideos.filter(v => v.id !== id));
  };

  // Format file size
  const formatFileSize = (bytes: number): string => {
    const units = ['B', 'KB', 'MB', 'GB'];
    let size = bytes;
    let unitIndex = 0;
    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex++;
    }
    return `${size.toFixed(2)} ${units[unitIndex]}`;
  };

  const getStatusIcon = (status: ScheduledVideo['status']) => {
    switch (status) {
      case 'published':
        return <CheckCircle className="w-5 h-5 text-green-500" />;
      case 'uploading':
      case 'pending':
        return <Loader className="w-5 h-5 text-blue-500 animate-spin" />;
      case 'failed':
        return <AlertCircle className="w-5 h-5 text-red-500" />;
      case 'scheduled':
        return <Calendar className="w-5 h-5 text-purple-500" />;
    }
  };

  return (
    <div className={`bg-white rounded-lg shadow p-6 ${className}`}>
      {/* Header */}
      <h2 className="text-2xl font-bold text-gray-900 mb-6">Scheduled Video Upload</h2>

      {/* Main Upload Section */}
      <div className="space-y-6 mb-8 pb-8 border-b border-gray-200">
        {/* Video Input */}
        <div>
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            onChange={handleVideoSelect}
            className="hidden"
          />
          <button
            onClick={() => videoInputRef.current?.click()}
            className="w-full px-6 py-8 border-2 border-dashed border-gray-300 rounded-lg hover:border-blue-500 transition-colors flex flex-col items-center gap-3 cursor-pointer"
          >
            <FileVideo className="w-12 h-12 text-gray-400" />
            <div className="text-center">
              <p className="font-semibold text-gray-700">Upload Video</p>
              <p className="text-sm text-gray-500 mt-1">
                {videoFile
                  ? `${videoFile.name} (${formatFileSize(videoFile.size)})`
                  : 'Click or drag to select a video file (max 5GB)'}
              </p>
            </div>
          </button>
        </div>

        {/* Metadata Form */}
        {videoFile && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Title *
              </label>
              <input
                type="text"
                value={metadata.title}
                onChange={(e) => setMetadata({ ...metadata, title: e.target.value })}
                placeholder="Enter video title"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description
              </label>
              <textarea
                value={metadata.description}
                onChange={(e) => setMetadata({ ...metadata, description: e.target.value })}
                placeholder="Enter video description (optional)"
                rows={3}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
              />
            </div>

            {/* Thumbnail */}
            <div>
              <input
                ref={thumbnailInputRef}
                type="file"
                accept="image/*"
                onChange={handleThumbnailSelect}
                className="hidden"
              />
              <button
                onClick={() => thumbnailInputRef.current?.click()}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors text-sm font-medium"
              >
                {thumbnailPreview ? 'Change Thumbnail' : 'Add Custom Thumbnail'}
              </button>
              {thumbnailPreview && (
                <img
                  src={thumbnailPreview}
                  alt="Thumbnail preview"
                  className="mt-3 w-full h-40 object-cover rounded-lg border border-gray-300"
                />
              )}
            </div>
          </div>
        )}

        {/* Upload Progress */}
        {isUploading && (
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-gray-700">Uploading...</span>
              <span className="text-gray-500">{Math.floor(uploadProgress)}%</span>
            </div>
            <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-300"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Error Message */}
        {errorMessage && (
          <div className="flex items-center gap-2 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            {errorMessage}
          </div>
        )}

        {/* Success Message */}
        {uploadStatus === 'success' && (
          <div className="flex items-center gap-2 p-4 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm">
            <CheckCircle className="w-5 h-5 flex-shrink-0" />
            Video uploaded successfully!
          </div>
        )}
      </div>

      {/* Scheduling Section (if video selected) */}
      {videoFile && uploadStatus === 'success' && (
        <div className="space-y-4 mb-6">
          <h3 className="text-lg font-semibold text-gray-900">Schedule Publication</h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date
              </label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Time
              </label>
              <input
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleUpload}
              disabled={isUploading}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 transition-colors font-medium flex items-center justify-center gap-2"
            >
              <Upload className="w-4 h-4" />
              Publish Now
            </button>

            <button
              onClick={handleSchedule}
              disabled={!scheduledDate || !scheduledTime || isUploading}
              className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:bg-gray-400 transition-colors font-medium flex items-center justify-center gap-2"
            >
              <Calendar className="w-4 h-4" />
              Schedule for Later
            </button>
          </div>
        </div>
      )}

      {/* Scheduled Videos List */}
      {scheduledVideos.length > 0 && (
        <div>
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Scheduled Videos</h3>
          <div className="space-y-3">
            {scheduledVideos.map(video => (
              <div key={video.id} className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
                <div className="flex items-center gap-3 flex-1">
                  {getStatusIcon(video.status)}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900 truncate">{video.title}</p>
                    <p className="text-sm text-gray-500">
                      {video.status === 'scheduled' && video.scheduledAt
                        ? `Scheduled for ${video.scheduledAt.toLocaleString()}`
                        : `Uploaded ${video.uploadedAt.toLocaleString()}`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs text-gray-500">{formatFileSize(video.fileSize)}</span>
                  {video.status === 'scheduled' && (
                    <button
                      onClick={() => deleteScheduledVideo(video.id)}
                      className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ScheduledVideoUploader;
