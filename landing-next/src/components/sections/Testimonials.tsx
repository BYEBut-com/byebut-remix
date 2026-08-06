const testimonials = [
  {
    quote:
      "Como ingeniero de software, no confío en apps que envían datos de mis hijos a la nube. ByeBut es la primera que entiendo y puedo auditar.",
    author: "Martín R.",
    location: "Montevideo",
    borderColor: "border-blue-500",
  },
  {
    quote:
      "No quiero espiar a mi hija. Quiero ayudarla a construir hábitos saludables. ByeBut es colaborativo, no invasivo.",
    author: "Laura G.",
    location: "Buenos Aires",
    borderColor: "border-emerald-500",
  },
  {
    quote:
      "Probé cuatro apps antes de ByeBut. Todas me pedían acceso a demasiadas cosas. Con esta me sentí cómoda desde el primer día — mis hijos usan el celular y yo sé que nadie más está mirando.",
    author: "Valeria M., mamá de 2 hijos",
    location: "Bogotá, Colombia",
    borderColor: "border-violet-500",
  },
];

export function Testimonials() {
  return (
    <section className="py-20 bg-white">
      <div className="max-w-6xl mx-auto px-5">
        <h2 className="text-4xl font-bold text-center mb-12">
          Lo que dicen nuestros beta testers
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
          {testimonials.map(({ quote, author, location, borderColor }) => (
            <figure
              key={author}
              className={`bg-gray-50 p-7 rounded-xl border-l-4 ${borderColor}`}
            >
              <blockquote className="text-base text-gray-600 italic mb-5">
                &ldquo;{quote}&rdquo;
              </blockquote>
              <figcaption className="font-semibold text-gray-900">
                — {author} · {location}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
