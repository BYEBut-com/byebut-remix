'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { BlogPost } from '@/data/blogPosts';
import { Search, X, ArrowRight, Clock, Calendar } from 'lucide-react';
import Link from 'next/link';

interface BlogSearchProps {
  posts: BlogPost[];
}

export function BlogSearch({ posts }: BlogSearchProps) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Fuzzy search implementation
  const filteredPosts = useMemo(() => {
    if (!query.trim()) return [];

    const searchTerms = query.toLowerCase().split(' ').filter(Boolean);

    return posts
      .map((post) => {
        let score = 0;
        const titleLower = post.title.toLowerCase();
        const excerptLower = post.excerpt.toLowerCase();
        const tagsLower = post.tags.map((t) => t.toLowerCase()).join(' ');
        const categoryLower = post.category.toLowerCase();

        searchTerms.forEach((term) => {
          // Exact match in title (highest score)
          if (titleLower.includes(term)) {
            score += 10;
            // Bonus for word boundary match
            if (titleLower.split(' ').some((w) => w === term)) {
              score += 5;
            }
          }

          // Match in excerpt
          if (excerptLower.includes(term)) {
            score += 3;
          }

          // Match in tags
          if (tagsLower.includes(term)) {
            score += 5;
          }

          // Match in category
          if (categoryLower.includes(term)) {
            score += 4;
          }
        });

        return { post, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((item) => item.post);
  }, [query, posts]);

  // Reset selection when results change
  useEffect(() => {
    setSelectedIndex(0);
  }, [filteredPosts]);

  // Close on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen || filteredPosts.length === 0) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % filteredPosts.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + filteredPosts.length) % filteredPosts.length);
        break;
      case 'Enter':
        e.preventDefault();
        if (filteredPosts[selectedIndex]) {
          window.location.href = `/blog/${filteredPosts[selectedIndex].slug}`;
        }
        break;
      case 'Escape':
        setIsOpen(false);
        inputRef.current?.blur();
        break;
    }
  };

  const clearSearch = () => {
    setQuery('');
    setIsOpen(false);
    inputRef.current?.focus();
  };

  return (
    <div ref={searchRef} className="relative w-full max-w-2xl mx-auto">
      {/* Search Input */}
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Buscar artículos..."
          className="w-full pl-12 pr-12 py-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all shadow-md"
        />
        {query && (
          <button
            onClick={clearSearch}
            className="absolute right-4 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Limpiar búsqueda"
          >
            <X className="w-5 h-5 text-slate-400" />
          </button>
        )}
      </div>

      {/* Search Results Dropdown */}
      {isOpen && query && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl z-50 overflow-hidden">
          {filteredPosts.length > 0 ? (
            <>
              <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-3 py-1">
                  {filteredPosts.length} resultado{filteredPosts.length !== 1 ? 's' : ''}
                </p>
              </div>
              <ul className="max-h-96 overflow-y-auto">
                {filteredPosts.map((post, index) => (
                  <li key={post.id}>
                    <Link
                      href={`/blog/${post.slug}`}
                      onClick={() => {
                        setIsOpen(false);
                        setQuery('');
                      }}
                      className={`block px-4 py-3 transition-colors ${
                        index === selectedIndex
                          ? 'bg-blue-50 dark:bg-blue-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span
                              className={`text-xxs font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${post.categoryColor.bg} ${post.categoryColor.border}`}
                            >
                              {post.category}
                            </span>
                          </div>
                          <h4 className="font-semibold text-slate-900 dark:text-white text-sm line-clamp-1">
                            {post.title}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                            {post.excerpt}
                          </p>
                          <div className="flex items-center gap-3 mt-2 text-xxs text-slate-400">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {post.date}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {post.readTime}
                            </span>
                          </div>
                        </div>
                        {index === selectedIndex && (
                          <ArrowRight className="w-4 h-4 text-blue-500 flex-shrink-0 mt-4" />
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="p-8 text-center">
              <Search className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <p className="text-slate-600 dark:text-slate-400 font-medium">
                No se encontraron resultados
              </p>
              <p className="text-sm text-slate-400 dark:text-slate-500 mt-1">
                Intenta con otros términos
              </p>
            </div>
          )}
        </div>
      )}

      {/* Keyboard hint */}
      {isOpen && filteredPosts.length > 0 && (
        <div className="absolute -bottom-8 left-0 text-xs text-slate-400 dark:text-slate-500 flex items-center gap-4">
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xxs">
              ↑↓
            </kbd>
            Navegar
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xxs">
              Enter
            </kbd>
            Seleccionar
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xxs">
              Esc
            </kbd>
            Cerrar
          </span>
        </div>
      )}
    </div>
  );
}
