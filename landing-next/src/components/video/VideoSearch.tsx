'use client';

import React, { useState, useEffect } from 'react';
import { Search, Calendar, Filter, X } from 'lucide-react';

interface VideoFilters {
  query: string;
  status?: 'draft' | 'scheduled' | 'published' | 'failed' | 'archived';
  dateFrom?: string;
  dateTo?: string;
}

interface VideoSearchProps {
  onSearch: (filters: VideoFilters) => void;
  onClear: () => void;
}

export function VideoSearch({ onSearch, onClear }: VideoSearchProps) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<string>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  // Debounced search (500ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      onSearch({
        query,
        status: (status as any) || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
    }, 500);

    return () => clearTimeout(timer);
  }, [query, status, dateFrom, dateTo, onSearch]);

  const hasFilters = query || status || dateFrom || dateTo;

  const handleClear = () => {
    setQuery('');
    setStatus('');
    setDateFrom('');
    setDateTo('');
    onClear();
  };

  return (
    <div className="space-y-4 mb-6">
      {/* Search Input */}
      <div className="relative">
        <Search className="absolute left-3 top-3 w-5 h-5 text-[#5C564D]" />
        <input
          type="text"
          placeholder="Buscar videos por título, descripción..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full pl-10 pr-4 py-2 border border-[#DDD6C8] rounded-lg focus:ring-2 focus:ring-[#E8451E] focus:border-transparent bg-[#FAF8F4] text-[#141210]"
        />
      </div>

      {/* Filter Toggle */}
      <button
        onClick={() => setShowFilters(!showFilters)}
        className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-colors ${
          showFilters
            ? 'border-[#E8451E] bg-[#E8451E]/10 text-[#E8451E]'
            : 'border-[#DDD6C8] bg-[#FAF8F4] hover:bg-[#F6F3EC] text-[#141210]'
        }`}
      >
        <Filter className="w-4 h-4" />
        Filtros {hasFilters && <span className="ml-2">✓</span>}
      </button>

      {/* Filters Panel */}
      {showFilters && (
        <div className="p-4 bg-[#FAF8F4] border border-[#DDD6C8] rounded-lg space-y-4">
          {/* Status Filter */}
          <div>
            <label className="block text-sm font-medium text-[#141210] mb-2" htmlFor="fld-estado">
              Estado
            </label>
            <select
              id="fld-estado"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-4 py-2 border border-[#DDD6C8] rounded-lg focus:ring-2 focus:ring-[#E8451E] bg-[#FAF8F4] text-[#141210]"
            >
              <option value="">Todos los estados</option>
              <option value="draft">Borrador</option>
              <option value="scheduled">Programado</option>
              <option value="published">Publicado</option>
              <option value="failed">Error</option>
              <option value="archived">Archivado</option>
            </select>
          </div>

          {/* Date Range Filter */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#141210] mb-2" htmlFor="fld-desde">
                Desde
              </label>
              <div className="relative">
                <Calendar className="absolute left-3 top-3 w-4 h-4 text-[#5C564D]" />
                <input
                  id="fld-desde"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-[#DDD6C8] rounded-lg bg-[#FAF8F4] text-[#141210]"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#141210] mb-2" htmlFor="fld-hasta">
                Hasta
              </label>
              <div className="relative">
                <Calendar className="absolute left-3 top-3 w-4 h-4 text-[#5C564D]" />
                <input
                  id="fld-hasta"
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-[#DDD6C8] rounded-lg bg-[#FAF8F4] text-[#141210]"
                />
              </div>
            </div>
          </div>

          {/* Clear Filters */}
          {hasFilters && (
            <button
              onClick={handleClear}
              className="flex items-center gap-2 px-4 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors text-sm"
            >
              <X className="w-4 h-4" />
              Limpiar filtros
            </button>
          )}
        </div>
      )}

      {/* Active Filters Display */}
      {hasFilters && (
        <div className="flex flex-wrap gap-2">
          {query && (
            <span className="inline-flex items-center gap-2 px-3 py-1 bg-[#E8451E]/10 text-[#E8451E] rounded-full text-sm">
              📝 {query}
              <button onClick={() => setQuery('')} className="ml-1 hover:text-[#141210] font-bold">
                ×
              </button>
            </span>
          )}
          {status && (
            <span className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-100 text-emerald-700 rounded-full text-sm">
              {status}
              <button
                onClick={() => setStatus('')}
                className="ml-1 hover:text-emerald-900 font-bold"
              >
                ×
              </button>
            </span>
          )}
          {(dateFrom || dateTo) && (
            <span className="inline-flex items-center gap-2 px-3 py-1 bg-violet-100 text-violet-700 rounded-full text-sm">
              📅 {dateFrom} a {dateTo}
              <button
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="ml-1 hover:text-violet-900 font-bold"
              >
                ×
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export default VideoSearch;
