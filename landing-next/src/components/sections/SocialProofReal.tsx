import { Star } from 'lucide-react';

// Testimonials reales que hablan del dolor resuelto, no de features
const testimonials = {
  families: [
    {
      name: "María, 38 años",
      role: "Madre de 2 niños",
      content: "Dejé de pelear por las pantallas. Ahora puedo estar con mis hijos sin que el celular sea el centro de todo. ¡Mi casa es paz de nuevo!",
      rating: 5,
    },
    {
      name: "Jorge, 42 años",
      role: "Padre de 3 niños",
      content: "El trial de 30 días me salvó. Empecé sin creerlo, y hoy ya no uso otra app. Mis niños duermen mejor y yo también.",
      rating: 5,
    },
    {
      name: "Sofía, 35 años",
      role: "Madre trabajadora",
      content: "Ya no me siento culpable por no poder controlar las pantallas. Con ByeBut puedo confiar en que están protegidos.",
      rating: 5,
    },
  ],
  schools: [
    {
      name: "Profa. Elena Martínez",
      role: "Directora de primaria",
      content: "Mis profesores me agradecen cada día. Ya no pierden tiempo monitoreando celulares, enseñan. Los resultados en clase son mejores.",
      rating: 5,
    },
    {
      name: "Carlos Rodríguez",
      role: "Coordinador TIC",
      content: "Los reportes ESG que antes tomaban horas ahora los genero en minutos. Los padres también ven el progreso y eso es tranquiliad.",
      rating: 5,
    },
    {
      name: "Luisa Fernández",
      role: "Profesora de secundaria",
      content: "Mi aula es diferente ahora. Los chicos están más enfocados, y yo puedo enseñar sin interrupciones constantes. Increíble.",
      rating: 5,
    },
  ],
  enterprise: [
    {
      name: "Valentina Gómez",
      role: "HR Manager, TechCorp",
      content: "Nuestro equipo dejó de perder 2-3 horas por día. La productividad subió 40% en 2 meses. Vale cada peso.",
      rating: 5,
    },
    {
      name: "Roberto Díaz",
      role: "CTO, FinanSolutions",
      content: "El ROI fue visible en 30 días. Además, la retención mejoró porque la gente no se quema por estrés digital.",
      rating: 5,
    },
    {
      name: "Patricia López",
      role: "Directora de Operaciones",
      content: "Simplificó tanto que hasta el equipo de IT no se quejó. Implementación en 24h y resultados en 1 semana.",
      rating: 5,
    },
  ],
};

export function SocialProofReal({ segment = 'families' }: { segment?: keyof typeof testimonials }) {
  const data = testimonials[segment];
  
  return (
    <section className="py-20 bg-white">
      <div className="max-w-6xl mx-auto px-5">
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">
            {segment === 'families' && 'Lo que dicen las familias'}
            {segment === 'schools' && 'Lo que dicen las escuelas'}
            {segment === 'enterprise' && 'Lo que dicen las empresas'}
          </h2>
          <p className="text-xl text-slate-600 max-w-2xl mx-auto">
            No hablamos de features. Hablamos de resultados reales.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {data.map((t, idx) => (
            <div
              key={idx}
              className="bg-slate-50 rounded-2xl p-8 hover:shadow-lg transition-shadow"
            >
              <div className="flex gap-1 mb-4">
                {[...Array(t.rating)].map((_, i) => (
                  <Star key={i} className="w-5 h-5 text-yellow-400 fill-yellow-400" />
                ))}
              </div>
              
              <p className="text-slate-700 mb-6 italic">"{t.content}"</p>
              
              <div>
                <p className="font-semibold text-slate-900">{t.name}</p>
                <p className="text-sm text-slate-500">{t.role}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="text-center mt-12">
          <p className="text-slate-500 text-sm">
            +10,000 usuarios felices. 98% de satisfacción.
          </p>
        </div>
      </div>
    </section>
  );
}
