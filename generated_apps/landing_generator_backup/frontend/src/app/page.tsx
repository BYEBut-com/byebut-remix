'use client';

import { useState } from 'react';
import axios from 'axios';

interface LandingFormData {
  appName: string;
  appType: string;
  features: string;
  template: string;
}

interface LandingSpec {
  app_name: string;
  tagline: string;
  description: string;
  hero: {
    headline: string;
    subheadline: string;
    cta_primary: string;
    cta_secondary?: string;
    badge?: string;
  };
  features: Array<{
    icon: string;
    title: string;
    description: string;
  }>;
  testimonials: Array<{
    name: string;
    role: string;
    quote: string;
    avatar_initials: string;
  }>;
  cta: {
    headline: string;
    subtext: string;
    button_label: string;
    button_url: string;
  };
  palette: {
    primary: string;
    accent: string;
    background: string;
    surface: string;
  };
  seo: {
    title: string;
    description: string;
    keywords: string[];
  };
}

export default function Home() {
  const [formData, setFormData] = useState<LandingFormData>({
    appName: '',
    appType: 'saas',
    features: '',
    template: 'modern',
  });
  const [landingSpec, setLandingSpec] = useState<LandingSpec | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await axios.post(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/generate`, {
        app_name: formData.appName,
        app_type: formData.appType,
        features: formData.features.split(',').map((f) => f.trim()),
        template: formData.template,
        user_message: `Generar landing para ${formData.appName}`,
      });
      setLandingSpec(response.data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Error al generar landing');
    } finally {
      setLoading(false);
    }
  };

  const handleExport = () => {
    if (!landingSpec) return;

    const html = generateHTML(landingSpec);
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${landingSpec.app_name.toLowerCase().replace(/\s+/g, '-')}-landing.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="min-h-screen p-8">
      <div className="max-w-7xl mx-auto">
        <header className="mb-12 text-center">
          <h1 className="text-5xl font-bold mb-4 bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
            Landing Generator SaaS
          </h1>
          <p className="text-xl text-gray-600 dark:text-gray-400">
            Genera landing pages procedimentales en segundos
          </p>
          <div className="mt-4 inline-block px-4 py-2 bg-purple-100 dark:bg-purple-900 rounded-full">
            <span className="text-purple-700 dark:text-purple-300 font-semibold">
              Freemium: 3 landings gratis • $29/mo ilimitado
            </span>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Formulario */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6">
            <h2 className="text-2xl font-bold mb-6">Configura tu Landing</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Nombre de la App</label>
                <input
                  type="text"
                  value={formData.appName}
                  onChange={(e) => setFormData({ ...formData, appName: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600"
                  placeholder="Ej: FitnessApp Pro"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Tipo de App</label>
                <select
                  value={formData.appType}
                  onChange={(e) => setFormData({ ...formData, appType: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600"
                >
                  <option value="saas">SaaS</option>
                  <option value="fitness">Fitness</option>
                  <option value="ecommerce">E-commerce</option>
                  <option value="dashboard">Dashboard</option>
                  <option value="messaging">Messaging</option>
                  <option value="content">Content</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  Features (separadas por coma)
                </label>
                <textarea
                  value={formData.features}
                  onChange={(e) => setFormData({ ...formData, features: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600"
                  placeholder="Ej: auth, realtime, payments, charts"
                  rows={3}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Template</label>
                <select
                  value={formData.template}
                  onChange={(e) => setFormData({ ...formData, template: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600"
                >
                  <option value="modern">Modern</option>
                  <option value="minimal">Minimal</option>
                  <option value="bold">Bold</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-purple-600 to-blue-600 text-white py-3 rounded-lg font-semibold hover:opacity-90 disabled:opacity-50"
              >
                {loading ? 'Generando...' : 'Generar Landing'}
              </button>
            </form>

            {error && (
              <div className="mt-4 p-4 bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-300 rounded-lg">
                {error}
              </div>
            )}
          </div>

          {/* Preview */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold">Preview en Tiempo Real</h2>
              {landingSpec && (
                <button
                  onClick={handleExport}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                >
                  Exportar HTML
                </button>
              )}
            </div>

            {landingSpec ? (
              <div className="border rounded-lg p-4 overflow-auto max-h-[600px]">
                <LandingPreview spec={landingSpec} />
              </div>
            ) : (
              <div className="text-center text-gray-500 py-12">
                <p>Completa el formulario para ver el preview</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

function LandingPreview({ spec }: { spec: LandingSpec }) {
  return (
    <div
      className="min-h-full"
      style={
        {
          '--primary': spec.palette.primary,
          '--accent': spec.palette.accent,
          '--background': spec.palette.background,
          '--surface': spec.palette.surface,
        } as React.CSSProperties
      }
    >
      {/* Hero */}
      <div className="text-center py-12 border-b">
        {spec.hero.badge && (
          <div className="inline-block px-3 py-1 bg-purple-100 dark:bg-purple-900 rounded-full text-sm mb-4">
            {spec.hero.badge}
          </div>
        )}
        <h3 className="text-3xl font-bold mb-2">{spec.hero.headline}</h3>
        <p className="text-gray-600 dark:text-gray-400 mb-6">{spec.hero.subheadline}</p>
        <div className="flex gap-4 justify-center">
          <button className="px-6 py-2 bg-purple-600 text-white rounded-lg">
            {spec.hero.cta_primary}
          </button>
          {spec.hero.cta_secondary && (
            <button className="px-6 py-2 border border-purple-600 text-purple-600 rounded-lg">
              {spec.hero.cta_secondary}
            </button>
          )}
        </div>
      </div>

      {/* Features */}
      <div className="py-12 border-b">
        <h4 className="text-2xl font-bold mb-6 text-center">Features</h4>
        <div className="grid grid-cols-2 gap-4">
          {spec.features.map((feature, idx) => (
            <div key={idx} className="p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
              <div className="text-2xl mb-2">{feature.icon}</div>
              <h5 className="font-semibold mb-1">{feature.title}</h5>
              <p className="text-sm text-gray-600 dark:text-gray-400">{feature.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Testimonials */}
      <div className="py-12 border-b">
        <h4 className="text-2xl font-bold mb-6 text-center">Testimonios</h4>
        <div className="grid grid-cols-2 gap-4">
          {spec.testimonials.map((testimonial, idx) => (
            <div key={idx} className="p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 bg-purple-600 text-white rounded-full flex items-center justify-center font-bold">
                  {testimonial.avatar_initials}
                </div>
                <div>
                  <div className="font-semibold">{testimonial.name}</div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">{testimonial.role}</div>
                </div>
              </div>
              <p className="text-sm italic">"{testimonial.quote}"</p>
            </div>
          ))}
        </div>
      </div>

      {/* CTA */}
      <div className="py-12 text-center">
        <h4 className="text-2xl font-bold mb-2">{spec.cta.headline}</h4>
        <p className="text-gray-600 dark:text-gray-400 mb-4">{spec.cta.subtext}</p>
        <button className="px-6 py-2 bg-purple-600 text-white rounded-lg">
          {spec.cta.button_label}
        </button>
      </div>
    </div>
  );
}

function generateHTML(spec: LandingSpec): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${spec.seo.title}</title>
  <meta name="description" content="${spec.seo.description}">
  <meta name="keywords" content="${spec.seo.keywords.join(', ')}">
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-gray-50">
  <div class="max-w-6xl mx-auto px-4 py-12">
    <!-- Hero -->
    <div class="text-center py-12 border-b">
      ${spec.hero.badge ? `<div class="inline-block px-3 py-1 bg-purple-100 rounded-full text-sm mb-4">${spec.hero.badge}</div>` : ''}
      <h1 class="text-4xl font-bold mb-4">${spec.hero.headline}</h1>
      <p class="text-xl text-gray-600 mb-6">${spec.hero.subheadline}</p>
      <div class="flex gap-4 justify-center">
        <button class="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700">${spec.hero.cta_primary}</button>
        ${spec.hero.cta_secondary ? `<button class="px-6 py-3 border border-purple-600 text-purple-600 rounded-lg hover:bg-purple-50">${spec.hero.cta_secondary}</button>` : ''}
      </div>
    </div>

    <!-- Features -->
    <div class="py-12 border-b">
      <h2 class="text-3xl font-bold mb-8 text-center">Features</h2>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        ${spec.features
          .map(
            (f) => `
          <div class="p-6 bg-white rounded-lg shadow hover:shadow-lg transition">
            <div class="text-3xl mb-3">${f.icon}</div>
            <h3 class="font-bold text-lg mb-2">${f.title}</h3>
            <p class="text-gray-600">${f.description}</p>
          </div>
        `
          )
          .join('')}
      </div>
    </div>

    <!-- Testimonials -->
    <div class="py-12 border-b">
      <h2 class="text-3xl font-bold mb-8 text-center">Testimonios</h2>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        ${spec.testimonials
          .map(
            (t) => `
          <div class="p-6 bg-white rounded-lg shadow">
            <div class="flex items-center gap-4 mb-4">
              <div class="w-12 h-12 bg-purple-600 text-white rounded-full flex items-center justify-center font-bold text-lg">${t.avatar_initials}</div>
              <div>
                <div class="font-bold">${t.name}</div>
                <div class="text-gray-600">${t.role}</div>
              </div>
            </div>
            <p class="text-gray-700 italic">"${t.quote}"</p>
          </div>
        `
          )
          .join('')}
      </div>
    </div>

    <!-- CTA -->
    <div class="py-12 text-center">
      <h2 class="text-3xl font-bold mb-4">${spec.cta.headline}</h2>
      <p class="text-xl text-gray-600 mb-6">${spec.cta.subtext}</p>
      <a href="${spec.cta.button_url}" class="inline-block px-8 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-lg font-semibold">${spec.cta.button_label}</a>
    </div>
  </div>
</body>
</html>`;
}
