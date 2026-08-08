import { ScrollReveal } from "@/components/ui/ScrollReveal";

const testimonials = [
  {
    quote:
      "Como ingeniero de software, no confío en apps que envían datos de mis hijos a la nube. ByeBut es la primera que entiendo, puedo auditar y me da total tranquilidad.",
    author: "Martín R.",
    role: "DevOps Engineer & Papá de 2 hijos",
    location: "Montevideo, Uruguay",
    initials: "MR",
    color: "from-blue-600 to-indigo-600",
  },
  {
    quote:
      "No quiero espiar a mi hija. Quiero ayudarla a construir hábitos digitales saludables en conjunto. ByeBut es colaborativo, respeta su espacio y fomenta la confianza.",
    author: "Laura G.",
    role: "Psicopedagoga & Mamá de Sofía",
    location: "Buenos Aires, Argentina",
    initials: "LG",
    color: "from-emerald-500 to-teal-500",
  },
  {
    quote:
      "Probé cuatro apps antes de ByeBut. Todas me pedían demasiados accesos y permisos raros. Con ByeBut mis hijos usan el celular de forma segura y yo sé que nadie comercializa sus vidas.",
    author: "Valeria M.",
    role: "Diseñadora UX & Mamá de 3 hijos",
    location: "Bogotá, Colombia",
    initials: "VM",
    color: "from-violet-600 to-purple-600",
  },
];

export function Testimonials() {
  return (
    <section className="py-24 bg-slate-50 relative overflow-hidden">
      {/* Ambient background decoration */}
      <div className="absolute top-[10%] left-[-15%] w-[400px] h-[400px] bg-violet-500/5 rounded-full blur-[110px]" />

      <div className="max-w-6xl mx-auto px-5 relative z-10">
        
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto mb-20">
          <ScrollReveal direction="up">
            <span className="text-blue-600 font-extrabold uppercase tracking-wider text-xs bg-blue-50 px-3 py-1.5 rounded-md">
              Testimonios de Confianza
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4">
              Lo que dicen nuestros beta testers
            </h2>
            <p className="text-lg text-slate-500">
              Familias que han recuperado el control y la armonía digital sin sacrificar un solo byte de privacidad.
            </p>
          </ScrollReveal>
        </div>

        {/* Testimonials Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {testimonials.map(({ quote, author, role, location, initials, color }, idx) => (
            <ScrollReveal
              key={author}
              direction="up"
              delay={idx * 150}
              className="h-full"
            >
              <figure className="bg-white p-8 rounded-2xl border border-slate-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 h-full flex flex-col justify-between">
                
                {/* Quote details */}
                <div>
                  {/* Star Rating SVG */}
                  <div className="flex gap-1 mb-6" aria-label="Calificación de 5 estrellas">
                    {[...Array(5)].map((_, i) => (
                      <svg
                        key={i}
                        viewBox="0 0 20 20"
                        fill="currentColor"
                        className="w-5 h-5 text-amber-400"
                        aria-hidden="true"
                      >
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                      </svg>
                    ))}
                  </div>

                  <blockquote className="text-slate-600 text-sm sm:text-base italic leading-relaxed mb-8">
                    &ldquo;{quote}&rdquo;
                  </blockquote>
                </div>

                {/* Author Info */}
                <figcaption className="flex items-center gap-4 border-t border-slate-50 pt-6">
                  {/* Styled avatar circle */}
                  <div className={`w-11 h-11 rounded-full bg-gradient-to-br ${color} text-white font-extrabold text-sm flex items-center justify-center shadow-md select-none`}>
                    {initials}
                  </div>
                  <div>
                    <div className="font-bold text-slate-800 text-sm">{author}</div>
                    <div className="text-slate-500 text-2xs font-semibold">{role}</div>
                    <div className="text-slate-400 text-3xs font-medium">{location}</div>
                  </div>
                </figcaption>

              </figure>
            </ScrollReveal>
          ))}
        </div>

      </div>
    </section>
  );
}
