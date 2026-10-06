'use client';

/**
 * ImageGallery Component - Thumbnail gallery with search/filter
 *
 * Features:
 * - Grid of thumbnails
 * - Modal preview on click
 * - Drag-drop to reorder
 * - Date filtering
 * - Search by name
 */

import React, { useState, useCallback, useMemo } from 'react';
import { X, Search, ChevronLeft, ChevronRight, Calendar } from 'lucide-react';

interface ThumbnailItem {
  id: string;
  title: string;
  imageUrl: string;
  date: Date;
  tags?: string[];
  videoId?: string;
}

interface ImageGalleryProps {
  items: ThumbnailItem[];
  onSelect?: (item: ThumbnailItem) => void;
  onReorder?: (items: ThumbnailItem[]) => void;
  className?: string;
}

export const ImageGallery: React.FC<ImageGalleryProps> = ({
  items,
  onSelect,
  onReorder,
  className = '',
}) => {
  // State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<ThumbnailItem | null>(null);
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [currentPreviewIndex, setCurrentPreviewIndex] = useState(0);

  // Filter items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesDate =
        !selectedDate ||
        item.date.toLocaleDateString() === new Date(selectedDate).toLocaleDateString();
      return matchesSearch && matchesDate;
    });
  }, [items, searchQuery, selectedDate]);

  // Sort by date descending (newest first)
  const sortedItems = useMemo(() => {
    return [...filteredItems].sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [filteredItems]);

  // Unique dates for filter
  const uniqueDates = useMemo(() => {
    const dates = new Set<string>();
    items.forEach((item) => {
      dates.add(item.date.toLocaleDateString());
    });
    return Array.from(dates).sort().reverse();
  }, [items]);

  // Handle item selection
  const handleSelectItem = (item: ThumbnailItem) => {
    setSelectedItemId(item.id);
    setPreviewItem(item);
    setCurrentPreviewIndex(sortedItems.findIndex((i) => i.id === item.id));
    onSelect?.(item);
  };

  // Navigation in preview modal
  const goToPrevious = () => {
    let newIndex = currentPreviewIndex - 1;
    if (newIndex < 0) newIndex = sortedItems.length - 1;
    setCurrentPreviewIndex(newIndex);
    setPreviewItem(sortedItems[newIndex]);
  };

  const goToNext = () => {
    let newIndex = currentPreviewIndex + 1;
    if (newIndex >= sortedItems.length) newIndex = 0;
    setCurrentPreviewIndex(newIndex);
    setPreviewItem(sortedItems[newIndex]);
  };

  // Drag handlers for reordering
  const handleDragStart = (itemId: string) => {
    setDraggedItemId(itemId);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (targetItemId: string) => {
    if (!draggedItemId || draggedItemId === targetItemId) {
      setDraggedItemId(null);
      return;
    }

    const sourceIndex = items.findIndex((i) => i.id === draggedItemId);
    const targetIndex = items.findIndex((i) => i.id === targetItemId);

    if (sourceIndex > -1 && targetIndex > -1) {
      const newItems = [...items];
      [newItems[sourceIndex], newItems[targetIndex]] = [
        newItems[targetIndex],
        newItems[sourceIndex],
      ];
      onReorder?.(newItems);
    }

    setDraggedItemId(null);
  };

  return (
    <div className={`bg-white rounded-lg shadow p-6 ${className}`}>
      {/* Header */}
      <h2 className="text-2xl font-bold text-gray-900 mb-6">Thumbnails Gallery</h2>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search by title..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        {/* Date Filter */}
        <div className="relative">
          <Calendar className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
          <select
            value={selectedDate || ''}
            onChange={(e) => setSelectedDate(e.target.value || null)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent appearance-none"
          >
            <option value="">All dates</option>
            {uniqueDates.map((date) => (
              <option key={date} value={date}>
                {date}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Results Count */}
      <div className="text-sm text-gray-600 mb-4">
        Showing {sortedItems.length} of {items.length} item{items.length !== 1 ? 's' : ''}
      </div>

      {/* Gallery Grid */}
      {sortedItems.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <p>No thumbnails found matching your filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {sortedItems.map((item) => (
            <div
              key={item.id}
              draggable
              onDragStart={() => handleDragStart(item.id)}
              onDragOver={handleDragOver}
              onDrop={() => handleDrop(item.id)}
              onClick={() => handleSelectItem(item)}
              className={`relative cursor-pointer group rounded-lg overflow-hidden border-2 transition-all ${
                selectedItemId === item.id
                  ? 'border-blue-500 shadow-lg'
                  : 'border-gray-200 hover:border-gray-300'
              } ${draggedItemId === item.id ? 'opacity-50' : ''}`}
            >
              {/* Image */}
              <img
                src={item.imageUrl}
                alt={item.title}
                className="w-full h-32 object-cover group-hover:brightness-75 transition-all"
              />

              {/* Overlay with Title */}
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/60 transition-colors flex items-end">
                <div className="w-full p-2 text-white text-xs font-semibold truncate bg-gradient-to-t from-black/80 to-transparent">
                  {item.title}
                </div>
              </div>

              {/* Selection Checkmark */}
              {selectedItemId === item.id && (
                <div className="absolute top-2 right-2 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center">
                  <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20">
                    <path
                      fillRule="evenodd"
                      d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                </div>
              )}

              {/* Date Badge */}
              <div className="absolute bottom-2 left-2 text-xs bg-black/60 text-white px-2 py-1 rounded">
                {item.date.toLocaleDateString()}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
          <div className="relative max-w-2xl w-full max-h-[80vh] flex flex-col">
            {/* Close Button */}
            <button
              onClick={() => setPreviewItem(null)}
              className="absolute -top-10 right-0 p-2 hover:bg-white/10 rounded-lg transition-colors"
              aria-label="Close preview"
            >
              <X className="w-6 h-6 text-white" />
            </button>

            {/* Image */}
            <img
              src={previewItem.imageUrl}
              alt={previewItem.title}
              className="w-full h-auto rounded-lg object-contain"
            />

            {/* Info */}
            <div className="bg-gray-900 text-white p-4 rounded-b-lg">
              <h3 className="text-lg font-semibold mb-2">{previewItem.title}</h3>
              <p className="text-sm text-gray-300 mb-3">
                {previewItem.date.toLocaleDateString()} {previewItem.date.toLocaleTimeString()}
              </p>
              {previewItem.tags && previewItem.tags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {previewItem.tags.map((tag) => (
                    <span key={tag} className="text-xs bg-blue-600 text-white px-2 py-1 rounded">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Navigation */}
            {sortedItems.length > 1 && (
              <div className="absolute inset-y-0 flex items-center justify-between px-4 pointer-events-none">
                <button
                  onClick={goToPrevious}
                  className="p-2 hover:bg-white/20 rounded-lg transition-colors pointer-events-auto"
                  aria-label="Previous image"
                >
                  <ChevronLeft className="w-6 h-6 text-white" />
                </button>

                <button
                  onClick={goToNext}
                  className="p-2 hover:bg-white/20 rounded-lg transition-colors pointer-events-auto"
                  aria-label="Next image"
                >
                  <ChevronRight className="w-6 h-6 text-white" />
                </button>
              </div>
            )}

            {/* Counter */}
            <div className="absolute bottom-4 right-4 bg-black/60 text-white text-sm px-3 py-1 rounded">
              {currentPreviewIndex + 1} / {sortedItems.length}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ImageGallery;
