'use client';

import { useState } from 'react';

interface GeneratorFormProps {
  template: string;
  onGenerate: (config: any) => Promise<void>;
  onBack: () => void;
}

export function GeneratorForm({ template, onGenerate, onBack }: GeneratorFormProps) {
  const [formData, setFormData] = useState({
    app_name: '',
    description: '',
    region: 'global',
    features: [] as string[],
    customization: {
      primary_color: '#3b82f6',
      secondary_color: '#8b5cf6',
    },
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const featuresByTemplate: Record<string, string[]> = {
    wellness: [
      'sentiment_tracking',
      'screen_time_analytics',
      'activity_classification',
      'daily_insights',
      'weekly_reports',
    ],
    parental: [
      'app_blocking',
      'schedule_enforcement',
      'content_filtering',
      'device_management',
      'activity_reports',
    ],
    co2: [
      'co2_calculator',
      'energy_tracking',
      'esg_certificates',
      'impact_reports',
      'carbon_credits',
    ],
  };

  const regions = template === 'co2' ? ['ES', 'US', 'EU', 'global'] : ['global', 'custom'];

  const handleFeatureToggle = (feature: string) => {
    setFormData((prev) => ({
      ...prev,
      features: prev.features.includes(feature)
        ? prev.features.filter((f) => f !== feature)
        : [...prev.features, feature],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (!formData.app_name.trim()) {
        throw new Error('App name is required');
      }
      if (!formData.description.trim()) {
        throw new Error('Description is required');
      }

      await onGenerate(formData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed');
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto bg-white rounded-lg shadow-lg p-8">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold">Customize Your App</h2>
        <button onClick={onBack} className="text-gray-600 hover:text-gray-900" disabled={loading}>
          ← Back
        </button>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-100 border border-red-400 text-red-700 rounded">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* App Name */}
        <div>
          <label
            className="block text-sm font-semibold text-gray-700 mb-2"
            htmlFor="generator-app-name"
          >
            App Name *
          </label>
          <input
            id="generator-app-name"
            name="generator-app-name"
            type="text"
            placeholder="e.g., My Wellness App"
            value={formData.app_name}
            onChange={(e) => setFormData({ ...formData, app_name: e.target.value })}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:border-transparent"
            disabled={loading}
          />
        </div>

        {/* Description */}
        <div>
          <label
            className="block text-sm font-semibold text-gray-700 mb-2"
            htmlFor="fld-description"
          >
            Description *
          </label>
          <textarea
            id="fld-description"
            placeholder="Describe your app's purpose and goals"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            rows={4}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:border-transparent"
            disabled={loading}
          />
        </div>

        {/* Region */}
        {template === 'co2' && (
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2" htmlFor="fld-region">
              Region
            </label>
            <select
              id="fld-region"
              value={formData.region}
              onChange={(e) => setFormData({ ...formData, region: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:border-transparent"
              disabled={loading}
            >
              {regions.map((region) => (
                <option key={region} value={region}>
                  {region === 'ES' && '🇪🇸 Spain'}
                  {region === 'US' && '🇺🇸 United States'}
                  {region === 'EU' && '🇪🇺 European Union'}
                  {region === 'global' && '🌍 Global'}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Features */}
        <div>
          <span className="block text-sm font-semibold text-gray-700 mb-3">Features</span>
          <div className="space-y-2">
            {featuresByTemplate[template]?.map((feature) => (
              <label key={feature} className="flex items-center">
                <input
                  type="checkbox"
                  checked={formData.features.includes(feature)}
                  onChange={() => handleFeatureToggle(feature)}
                  className="w-4 h-4 rounded border-gray-300 text-blue-600"
                  disabled={loading}
                />
                <span className="ml-3 text-sm text-gray-700">
                  {feature.replace(/_/g, ' ').toUpperCase()}
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Colors */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label
              className="block text-sm font-semibold text-gray-700 mb-2"
              htmlFor="fld-primary-color"
            >
              Primary Color
            </label>
            <div className="flex items-center space-x-2">
              <input
                id="fld-primary-color"
                type="color"
                value={formData.customization.primary_color}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    customization: {
                      ...formData.customization,
                      primary_color: e.target.value,
                    },
                  })
                }
                className="w-16 h-10 rounded cursor-pointer"
                disabled={loading}
              />
              <span className="text-sm text-gray-600">{formData.customization.primary_color}</span>
            </div>
          </div>

          <div>
            <label
              className="block text-sm font-semibold text-gray-700 mb-2"
              htmlFor="fld-secondary-color"
            >
              Secondary Color
            </label>
            <div className="flex items-center space-x-2">
              <input
                id="fld-secondary-color"
                type="color"
                value={formData.customization.secondary_color}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    customization: {
                      ...formData.customization,
                      secondary_color: e.target.value,
                    },
                  })
                }
                className="w-16 h-10 rounded cursor-pointer"
                disabled={loading}
              />
              <span className="text-sm text-gray-600">
                {formData.customization.secondary_color}
              </span>
            </div>
          </div>
        </div>

        {/* Buttons */}
        <div className="flex space-x-4 pt-4">
          <button
            type="submit"
            disabled={loading || !formData.app_name.trim()}
            className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition"
          >
            {loading ? 'Generating...' : 'Generate App'}
          </button>
          <button
            type="button"
            onClick={onBack}
            disabled={loading}
            className="px-6 py-3 border border-gray-300 rounded-lg font-semibold hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
