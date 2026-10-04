import { GRADIENTS } from '@/lib/design-constants';

interface TrustBenefit {
  shortLabel: string;
  fullLabel: string;
}

interface VerticalTrustBenefitsProps {
  benefits: TrustBenefit[];
  title?: string;
  subtitle?: string;
  gradient?: string;
}

export default function VerticalTrustBenefits({
  benefits,
  title = 'Por Qué Eligen ByeBut',
  subtitle = 'Soluciones que funcionan en el mundo real con garantías de nivel empresarial',
  gradient,
}: VerticalTrustBenefitsProps) {
  const heroGradient = gradient || GRADIENTS.enterprise.hero;

  return (
    <section className="py-16 bg-white">
      <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">
            {title}
          </h2>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">
            {subtitle}
          </p>
        </div>

        <div className={`bg-gradient-to-br ${heroGradient} rounded-2xl p-8 text-white`}>
          <div className="grid md:grid-cols-4 gap-6 text-center">
            {benefits.map((benefit, index) => (
              <div key={index}>
                <div className="text-4xl font-bold mb-2">
                  {benefit.shortLabel}
                </div>
                <div className="text-blue-100">
                  {benefit.fullLabel}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
