import React, { useState, useRef, useEffect } from 'react';
import { Search, X } from 'lucide-react';

interface CollapsibleSearchProps {
  onSearch?: (query: string) => void;
  placeholder?: string;
  className?: string;
}

/**
 * Collapsible Search Component para mobile
 * Compacto por defecto, expande on click
 * Auto-focus cuando expande
 * 
 * @example
 * ```tsx
 * <CollapsibleSearch 
 *   onSearch={(query) => console.log('Search:', query)}
 *   placeholder="Search ByeBut..."
 * />
 * ```
 */
export const CollapsibleSearch: React.FC<CollapsibleSearchProps> = ({
  onSearch,
  placeholder = 'Search...',
  className = '',
}) => {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  
  useEffect(() => {
    if (expanded && inputRef.current) {
      inputRef.current.focus();
    }
  }, [expanded]);
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim() && onSearch) {
      onSearch(query.trim());
    }
  };
  
  const handleClear = () => {
    setQuery('');
    setExpanded(false);
  };
  
  if (!expanded) {
    return (
      <button
        onClick={() => setExpanded(true)}
        className={`
          mobile-touch-target
          p-2 rounded-full 
          bg-gray-100 dark:bg-gray-800 
          hover:bg-gray-200 dark:hover:bg-gray-700
          transition-colors
          ${className}
        `}
        aria-label="Expand search"
      >
        <Search size={20} aria-hidden="true" />
      </button>
    );
  }
  
  return (
    <form 
      onSubmit={handleSubmit}
      className={`
        relative flex items-center gap-2
        ${className}
      `}
    >
      <div className="relative flex-1">
        <Search 
          size={18} 
          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onBlur={() => {
            // Delay to allow click events on buttons
            setTimeout(() => {
              if (!query.trim()) {
                setExpanded(false);
              }
            }, 200);
          }}
          placeholder={placeholder}
          className="
            w-full pl-10 pr-10 py-2 
            rounded-full border 
            border-gray-300 dark:border-gray-700
            bg-white dark:bg-gray-800
            focus:outline-none focus:ring-2 focus:ring-blue-500
            text-sm
          "
          aria-label="Search input"
        />
        {query && (
          <button
            type="button"
            onClick={handleClear}
            className="
              absolute right-2 top-1/2 -translate-y-1/2
              p-1 rounded-full
              hover:bg-gray-100 dark:hover:bg-gray-700
              transition-colors
            "
            aria-label="Clear search"
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </form>
  );
};
