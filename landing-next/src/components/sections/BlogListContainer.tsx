'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { BlogPost } from '@/data/blogPosts';
import { captureNewsletterLead } from '@/lib/crmIntegration';
import { Search, Calendar, Clock, ArrowRight, X, TrendingUp, BookOpen } from 'lucide-react';

interface BlogListContainerProps {
  posts: BlogPost[];
}

export function BlogListContainer({ posts }: BlogListContainerProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [newsletterEmail, setNewsletterEmail] = useState<string>('');
  const [newsletterState, setNewsletterState] = useState<{
    type: 'idle' | 'success' | 'error';
    message: string;
  }>({ type: 'idle', message: '' });
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [mounted, setMounted] = useState(false);

  // Extract all categories
  const categories = useMemo(() => {
    const cats = new Set(posts.map((post) => post.category));
    return ['Todos', ...Array.from(cats)];
  }, [posts]);

  // Find featured post
  const featuredPost = useMemo(() => {
    return posts.find((post) => post.featured) || posts[0];
  }, [posts]);

  // Fuzzy search implementation
  const fuzzyMatch = useCallback((text: string, query: string): boolean => {
    if (!query) return true;
    const cleanText = text.toLowerCase();
    const cleanQuery = query.toLowerCase();

    // Exact match
    if (cleanText.includes(cleanQuery)) return true;

    // Fuzzy match - allow character gaps
    let queryIndex = 0;
    for (let i = 0; i < cleanText.length && queryIndex < cleanQuery.length; i++) {
      if (cleanText[i] === cleanQuery[queryIndex]) {
        queryIndex++;
      }
    }
    return queryIndex === cleanQuery.length;
  }, []);

  // Filter posts (excluding featured post if no category or search is active, or including it if matches search)
  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      // Category filter
      const matchesCategory = selectedCategory === 'Todos' || post.category === selectedCategory;

      // Search query filter with fuzzy matching
      const cleanQuery = searchQuery.trim();
      const matchesSearch =
        cleanQuery === '' ||
        fuzzyMatch(post.title, cleanQuery) ||
        fuzzyMatch(post.excerpt, cleanQuery) ||
        post.tags.some((tag) => fuzzyMatch(tag, cleanQuery)) ||
        fuzzyMatch(post.author.name, cleanQuery);

      return matchesCategory && matchesSearch;
    });
  }, [posts, selectedCategory, searchQuery, fuzzyMatch]);

  const handleNewsletterSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedEmail = newsletterEmail.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setNewsletterState({
        type: 'error',
        message: 'Ingresá un email válido para recibir el boletín.',
      });
      return;
    }

    const result = await Promise.resolve(captureNewsletterLead(trimmedEmail, 'blog_newsletter'));

    if (result.success) {
      setNewsletterState({
        type: 'success',
        message: '¡Gracias! Ya te sumamos al boletín de familias y seguridad digital.',
      });
      setNewsletterEmail('');
      return;
    }

    setNewsletterState({
      type: 'error',
      message: result.error || 'No pudimos completar el registro. Intentá nuevamente.',
    });
  };

  // Keyboard navigation for search
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev < filteredPosts.length - 1 ? prev + 1 : prev));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : 0));
      } else if (e.key === 'Enter' && highlightedIndex >= 0) {
        e.preventDefault();
        const selectedPost = filteredPosts[highlightedIndex];
        if (selectedPost) {
          window.location.href = `/blog/${selectedPost.slug}`;
        }
      } else if (e.key === 'Escape') {
        setSearchQuery('');
        setHighlightedIndex(-1);
        setIsSearchFocused(false);
      }
    },
    [filteredPosts, highlightedIndex]
  );

  // Clear search
  const clearSearch = () => {
    setSearchQuery('');
    setHighlightedIndex(-1);
  };

  // Initialize mounted state
  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div className="space-y-12">
      {/* Featured Post Card (Only show if no active search or if it matches search & selected category is Todos/matches) */}
      {selectedCategory === 'Todos' && searchQuery.trim() === '' && featuredPost && mounted && (
        <div className="glass-light dark:glass rounded-3xl overflow-hidden border border-slate-200/50 dark:border-slate-800/50 shadow-2xl relative group animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="absolute inset-0 bg-gradient-to-r from-blue-500/5 via-violet-500/5 to-emerald-500/5 dark:from-blue-600/5 dark:via-violet-600/5 dark:to-emerald-600/5 pointer-events-none" />

          <div className="grid md:grid-cols-12 gap-6 p-8 md:p-12 items-center">
            {/* Featured label & details */}
            <div className="md:col-span-7 space-y-6">
              <div className="flex items-center gap-3">
                <span className="bg-blue-600 text-white text-xxs font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-md animate-pulse">
                  DESTACADO
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-xxs font-bold uppercase tracking-wider border ${featuredPost.categoryColor.bg} ${featuredPost.categoryColor.border}`}
                >
                  {featuredPost.category}
                </span>
              </div>

              <h2 className="text-2xl md:text-4xl font-extrabold font-display leading-tight text-slate-950 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                <Link href={`/blog/${featuredPost.slug}`}>{featuredPost.title}</Link>
              </h2>

              <p className="text-slate-600 dark:text-slate-300 text-base md:text-lg leading-relaxed line-clamp-3 font-light">
                {featuredPost.excerpt}
              </p>

              <div className="flex items-center gap-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-blue-500" />
                  {featuredPost.date}
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-violet-500" />
                  {featuredPost.readTime}
                </span>
              </div>

              <div className="pt-2">
                <Link
                  href={`/blog/${featuredPost.slug}`}
                  className="inline-flex items-center gap-2 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white font-bold px-6 py-3 rounded-full transition-all shadow-lg hover:shadow-xl hover:scale-105 text-sm"
                >
                  Leer Artículo Completo
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Author card preview */}
            <div className="md:col-span-5 flex flex-col items-center justify-center p-6 md:p-8 bg-slate-100/50 dark:bg-slate-900/50 rounded-2xl border border-slate-200/50 dark:border-slate-800/50">
              <img
                src={featuredPost.author.avatar}
                alt={featuredPost.author.name}
                className="w-16 h-16 rounded-full border-4 border-white dark:border-slate-800 shadow-xl object-cover mb-4"
              />
              <span className="text-xxs font-black tracking-widest text-blue-600 dark:text-blue-400 uppercase mb-1">
                Escrito Por
              </span>
              <h3 className="font-bold text-slate-950 dark:text-white text-base">
                {featuredPost.author.name}
              </h3>
              <p className="text-xxs text-slate-500 dark:text-slate-400 text-center font-medium line-clamp-1 max-w-[200px] mt-1">
                {featuredPost.author.role}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Filter and Search Controls */}
      <div className="flex flex-col md:flex-row gap-6 items-center justify-between p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 shadow-lg">
        {/* Category Pill Filters */}
        <div className="flex flex-wrap gap-2 w-full md:w-auto">
          {categories.map((category) => (
            <button
              key={category}
              onClick={() => {
                setSelectedCategory(category);
                setHighlightedIndex(-1);
              }}
              className={`px-4 py-2 rounded-full text-xs font-bold transition-all ${
                selectedCategory === category
                  ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950 shadow-md scale-105'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {category}
            </button>
          ))}
        </div>

        {/* Search bar with keyboard navigation */}
        <div className="relative w-full md:w-80">
          <input
            id="blog-search-input"
            name="q"
            type="text"
            placeholder="Buscar artículos... (⌘K)"
            aria-label="Buscar artículos del blog"
            autoComplete="off"
            value={searchQuery === ' ' ? '' : searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setHighlightedIndex(-1);
            }}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setTimeout(() => setIsSearchFocused(false), 200)}
            onKeyDown={handleKeyDown}
            className="w-full bg-slate-100 hover:bg-slate-200/70 focus:bg-white dark:bg-slate-800 dark:hover:bg-slate-700/70 dark:focus:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 text-sm font-medium rounded-full pl-10 pr-10 py-3 border border-transparent focus:border-blue-500/50 outline-none transition-all shadow-inner"
          />
          <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
          {searchQuery && (
            <button
              onClick={clearSearch}
              className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
              aria-label="Limpiar búsqueda"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Search hints */}
      {searchQuery && isSearchFocused && (
        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-4 px-2">
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 rounded text-xxs font-mono">
              ↑↓
            </kbd>
            Navegar
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 rounded text-xxs font-mono">
              Enter
            </kbd>
            Seleccionar
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 rounded text-xxs font-mono">
              Esc
            </kbd>
            Cerrar
          </span>
          <span className="ml-auto">
            {filteredPosts.length} {filteredPosts.length === 1 ? 'resultado' : 'resultados'}
          </span>
        </div>
      )}

      {/* Grid of Articles */}
      {filteredPosts.length > 0 ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredPosts.map((post, index) => (
            <article
              key={post.id}
              className={`group flex flex-col h-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/50 dark:border-slate-800/50 hover:border-blue-500/20 dark:hover:border-blue-500/20 shadow-md hover:shadow-2xl transition-all overflow-hidden card-premium ${
                highlightedIndex === index
                  ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-slate-900'
                  : ''
              }`}
            >
              <div className="p-8 flex flex-col justify-between flex-grow space-y-6">
                <div className="space-y-4">
                  {/* Category & Badge */}
                  <div className="flex items-center justify-between">
                    <span
                      className={`px-3 py-1 rounded-full text-xxs font-bold uppercase tracking-wider border ${post.categoryColor.bg} ${post.categoryColor.border}`}
                    >
                      {post.category}
                    </span>
                    {post.featured && (
                      <span className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 text-xxs font-black px-2 py-0.5 rounded">
                        DESTACADO
                      </span>
                    )}
                  </div>

                  {/* Title Link */}
                  <h3 className="text-xl font-bold font-display text-slate-950 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-tight line-clamp-2">
                    <Link href={`/blog/${post.slug}`}>{post.title}</Link>
                  </h3>

                  {/* Excerpt */}
                  <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed line-clamp-3 font-light">
                    {post.excerpt}
                  </p>

                  {/* Tags preview */}
                  <div className="flex flex-wrap gap-1.5">
                    {post.tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="text-xxs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Author profile & meta footer */}
                <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800/50">
                  <div className="flex items-center gap-3">
                    <img
                      src={post.author.avatar}
                      alt={post.author.name}
                      className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 object-cover"
                    />
                    <div>
                      <h4 className="font-bold text-slate-900 dark:text-white text-xs">
                        {post.author.name}
                      </h4>
                      <p className="text-xxs text-slate-400 dark:text-slate-500 line-clamp-1 max-w-[150px]">
                        {post.author.role}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-slate-400 dark:text-slate-500 text-xxs font-semibold">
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
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="text-center py-20 glass-light dark:glass rounded-3xl border border-slate-200 dark:border-slate-800 animate-in fade-in slide-in-from-bottom-4 duration-300">
          <Search className="w-12 h-12 text-slate-400 mx-auto mb-4" />
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            No se encontraron artículos
          </h3>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-2 max-w-xs mx-auto">
            Probá ajustando los filtros de categoría o buscando otros términos.
          </p>
          <button
            onClick={clearSearch}
            className="mt-4 text-blue-600 dark:text-blue-400 hover:underline text-sm font-medium"
          >
            Limpiar búsqueda
          </button>
        </div>
      )}

      {/* Newsletter Subscribe Banner */}
      <div className="mt-20 p-8 md:p-12 rounded-3xl glass-light dark:glass border border-slate-200 dark:border-slate-800 shadow-xl relative overflow-hidden text-center max-w-4xl mx-auto">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-500/5 via-violet-500/5 to-emerald-500/5 dark:from-blue-600/5 dark:via-violet-600/5 dark:to-emerald-600/5 pointer-events-none" />

        <div className="relative z-10 space-y-6">
          <h3 className="text-2xl md:text-3xl font-extrabold font-display text-slate-950 dark:text-white">
            Unite a nuestra comunidad de familias conscientes
          </h3>

          <p className="text-slate-600 dark:text-slate-400 text-sm md:text-base max-w-xl mx-auto font-light">
            Recibí un resumen mensual con los mejores consejos de psicólogos infantiles, análisis de
            nuevas apps populares y guías de privacidad. Sin spam.
          </p>

          <form
            className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto"
            onSubmit={handleNewsletterSubmit}
          >
            <input
              id="blog-newsletter-email"
              name="email"
              type="email"
              autoComplete="email"
              aria-label="Correo electrónico para newsletter"
              placeholder="Tu correo electrónico..."
              required
              value={newsletterEmail}
              onChange={(event) => setNewsletterEmail(event.target.value)}
              className="flex-grow bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 text-sm font-medium rounded-full px-6 py-4 border border-transparent focus:border-blue-500/50 outline-none transition-all shadow-inner"
            />
            <button
              type="submit"
              className="bg-slate-950 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 font-bold px-8 py-4 rounded-full transition-all shadow-lg hover:shadow-xl hover:scale-105 text-sm whitespace-nowrap"
            >
              Suscribirme Gratis
            </button>
          </form>

          {newsletterState.message && (
            <p
              aria-live="polite"
              className={`text-sm ${newsletterState.type === 'success' ? 'text-emerald-600' : 'text-red-600'}`}
            >
              {newsletterState.message}
            </p>
          )}
        </div>
      </div>

      {/* RSS Feed Link */}
      <div className="flex justify-center items-center gap-4 text-sm text-slate-500 dark:text-slate-400">
        <Link
          href="/api/blog/rss"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
        >
          <BookOpen className="w-4 h-4" />
          Suscribirse al RSS Feed
        </Link>
        <span className="text-slate-300 dark:text-slate-700">|</span>
        <span className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4" />
          {posts.length} artículos publicados
        </span>
      </div>
    </div>
  );
}
