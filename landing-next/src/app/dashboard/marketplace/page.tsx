'use client';

import { useState, useEffect } from 'react';
import { ShoppingBag, Star, Download, Filter, Search } from 'lucide-react';

interface MarketplaceItem {
  id: string;
  name: string;
  description: string;
  category: 'apps' | 'extensions' | 'themes' | 'plugins';
  price: number;
  rating: number;
  downloads: number;
  author: string;
  featured: boolean;
  image?: string;
}

export default function MarketplacePage() {
  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | 'apps' | 'extensions' | 'themes' | 'plugins'
  >('all');

  useEffect(() => {
    // Mock data - replace with real API call
    setItems([
      {
        id: '1',
        name: 'Advanced Screen Time Tracker',
        description: 'Detailed analytics and reporting for screen time usage',
        category: 'apps',
        price: 0,
        rating: 4.8,
        downloads: 12500,
        author: 'ByeBut Official',
        featured: true,
      },
      {
        id: '2',
        name: 'Educational Content Filter',
        description: 'AI-powered content filtering for educational content',
        category: 'extensions',
        price: 4.99,
        rating: 4.5,
        downloads: 8200,
        author: 'EduTech Labs',
        featured: true,
      },
      {
        id: '3',
        name: 'Dark Theme Pack',
        description: 'Beautiful dark themes for your dashboard',
        category: 'themes',
        price: 2.99,
        rating: 4.7,
        downloads: 15400,
        author: 'ThemeMaster',
        featured: false,
      },
      {
        id: '4',
        name: 'Health & Wellness Plugin',
        description: 'Track physical activity and wellness metrics',
        category: 'plugins',
        price: 0,
        rating: 4.6,
        downloads: 9300,
        author: 'Wellness Co',
        featured: false,
      },
      {
        id: '5',
        name: 'Family Calendar Integration',
        description: 'Sync family schedules and events',
        category: 'apps',
        price: 5.99,
        rating: 4.9,
        downloads: 6700,
        author: 'ByeBut Official',
        featured: true,
      },
    ]);
    setLoading(false);
  }, []);

  const filteredItems = items.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = categoryFilter === 'all' || item.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'apps':
        return 'bg-blue-100 text-blue-800';
      case 'extensions':
        return 'bg-purple-100 text-purple-800';
      case 'themes':
        return 'bg-pink-100 text-pink-800';
      case 'plugins':
        return 'bg-green-100 text-green-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-600">Cargando marketplace...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <h1 className="text-2xl font-bold text-gray-900">Marketplace</h1>
          <p className="text-gray-600">Descubre apps, extensiones y temas para tu dashboard</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Search and Filters */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <input
                type="text"
                placeholder="Buscar apps, extensiones..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>
            <div className="flex gap-2">
              {(['all', 'apps', 'extensions', 'themes', 'plugins'] as const).map((category) => (
                <button
                  key={category}
                  onClick={() => setCategoryFilter(category)}
                  className={`px-4 py-2 rounded-lg font-medium ${
                    categoryFilter === category
                      ? 'bg-indigo-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {category === 'all' ? 'Todos' : category}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Featured Section */}
        {categoryFilter === 'all' && (
          <div className="mb-8">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Destacados</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {items
                .filter((item) => item.featured)
                .map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-lg shadow-lg hover:shadow-xl transition border-2 border-indigo-500"
                  >
                    <div className="p-6">
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex-1">
                          <span
                            className={`inline-block px-2 py-1 rounded text-xs font-medium mb-2 ${getCategoryColor(item.category)}`}
                          >
                            {item.category}
                          </span>
                          <h3 className="text-lg font-semibold text-gray-900">{item.name}</h3>
                          <p className="text-sm text-gray-600 mt-1">{item.description}</p>
                        </div>
                        <span className="bg-yellow-100 text-yellow-800 text-xs font-medium px-2 py-1 rounded">
                          Featured
                        </span>
                      </div>

                      <div className="flex items-center gap-4 text-sm text-gray-600 mb-4">
                        <div className="flex items-center gap-1">
                          <Star className="w-4 h-4 text-yellow-500 fill-current" />
                          <span>{item.rating}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Download className="w-4 h-4" />
                          <span>{(item.downloads / 1000).toFixed(1)}k</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-2xl font-bold text-gray-900">
                            {item.price === 0 ? 'Gratis' : `$${item.price}`}
                          </span>
                          <p className="text-xs text-gray-500">por {item.author}</p>
                        </div>
                        <button className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 font-medium">
                          Instalar
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* All Items */}
        <div>
          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            {categoryFilter === 'all' ? 'Todos los Items' : categoryFilter}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredItems.map((item) => (
              <div key={item.id} className="bg-white rounded-lg shadow hover:shadow-lg transition">
                <div className="p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex-1">
                      <span
                        className={`inline-block px-2 py-1 rounded text-xs font-medium mb-2 ${getCategoryColor(item.category)}`}
                      >
                        {item.category}
                      </span>
                      <h3 className="text-lg font-semibold text-gray-900">{item.name}</h3>
                      <p className="text-sm text-gray-600 mt-1">{item.description}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-sm text-gray-600 mb-4">
                    <div className="flex items-center gap-1">
                      <Star className="w-4 h-4 text-yellow-500 fill-current" />
                      <span>{item.rating}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Download className="w-4 h-4" />
                      <span>{(item.downloads / 1000).toFixed(1)}k</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-2xl font-bold text-gray-900">
                        {item.price === 0 ? 'Gratis' : `$${item.price}`}
                      </span>
                      <p className="text-xs text-gray-500">por {item.author}</p>
                    </div>
                    <button className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 font-medium">
                      Instalar
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {filteredItems.length === 0 && (
            <div className="bg-white rounded-lg shadow p-12 text-center">
              <ShoppingBag className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600">No se encontraron items</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
