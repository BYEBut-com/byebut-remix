import Link from 'next/link';

interface PricingTier {
  name: string;
  description: string;
  price: string | number;
  period?: string;
  features: string[];
  popular?: boolean;
  ctaText?: string;
  ctaLink?: string;
}

interface VerticalPricingCardsProps {
  tiers: PricingTier[];
  gradient?: string;
}

export default function VerticalPricingCards({
  tiers,
  gradient = 'from-indigo-600 to-purple-600',
}: VerticalPricingCardsProps) {
  return (
    <section className="bg-gray-50 py-16">
      <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">
            Precios por Tamaño
          </h2>
          <p className="text-xl text-gray-600">
            Planes diseñados para cada etapa de crecimiento
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {tiers.map((tier, index) => (
            <div
              key={index}
              className={`bg-white rounded-2xl shadow-lg p-8 ${
                tier.popular ? 'border-2 border-indigo-500' : ''
              }`}
            >
              {tier.popular && (
                <div className="text-slate-900 font-semibold mb-2">
                  Más Popular
                </div>
              )}
              <h3 className="text-2xl font-bold text-gray-900 mb-2">
                {tier.name}
              </h3>
              <p className="text-gray-600 mb-4">{tier.description}</p>
              <div className="text-4xl font-bold text-slate-900 mb-4">
                {tier.price}
                {tier.period && (
                  <span className="text-lg text-gray-500">{tier.period}</span>
                )}
              </div>
              <ul className="space-y-3 mb-6">
                {tier.features.map((feature, idx) => (
                  <li key={idx} className="flex items-center">
                    <svg
                      className="w-5 h-5 text-green-500 mr-2"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                    {feature}
                  </li>
                ))}
              </ul>
              <Link
                href={tier.ctaLink || '#'}
                className={`block text-center bg-gradient-to-r ${gradient} text-white py-3 rounded-lg font-semibold hover:opacity-90 transition-opacity`}
              >
                {tier.ctaText || 'Get Started'}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
