import { Header } from "@/components/sections/Header";
import { Footer } from "@/components/sections/Footer";

export const dynamic = 'force-static';

export default function AboutPage() {
  return (
    <main>
      <Header />
      <div className="min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Sobre Nosotros</h1>
          <p className="text-slate-600 leading-relaxed mb-8">
            ByeBut nació de una necesidad real: ayudar a las familias argentinas a crear relaciones más saludables con la tecnología.
          </p>
          
          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Nuestra Historia</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Fundado en 2026 en Buenos Aires, ByeBut comenzó como un proyecto personal cuando nuestros fundadores notaron cómo el tiempo excesivo de pantalla estaba afectando la dinámica familiar. Las soluciones existentes eran invasivas, costosas, o requerían datos en la nube.
            </p>
            <p className="text-slate-600 leading-relaxed mb-6">
              Decidimos crear algo diferente: una herramienta que respetara la privacidad familiar mientras proporcionara control efectivo sobre el tiempo de pantalla.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Nuestra Misión</h2>
            <p className="text-slate-600 leading-relaxed mb-6">
              Empoderar a las familias para crear relaciones digitales saludables mediante herramientas de control parental que respeten la privacidad y promuevan el bienestar familiar.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Nuestros Valores</h2>
            <div className="grid md:grid-cols-2 gap-6 mb-8">
              <div className="bg-slate-50 p-6 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">Privacidad Primero</h3>
                <p className="text-slate-600 text-sm">Creemos que los datos familiares deben permanecer en la familia.</p>
              </div>
              <div className="bg-slate-50 p-6 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">Transparencia</h3>
                <p className="text-slate-600 text-sm">Sin sorpresas, sin términos ocultos, sin recopilación de datos secreta.</p>
              </div>
              <div className="bg-slate-50 p-6 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">Bienestar Familiar</h3>
                <p className="text-slate-600 text-sm">Nuestras herramientas están diseñadas para fortalecer relaciones, no solo controlar tiempo.</p>
              </div>
              <div className="bg-slate-50 p-6 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">Accesibilidad</h3>
                <p className="text-slate-600 text-sm">El control parental efectivo debe estar al alcance de todas las familias.</p>
              </div>
            </div>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Por Qué Local-First</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Elegimos una arquitectura Local-First porque creemos que:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Los datos de los niños no deberían estar en servidores de terceros</li>
              <li>Las familias merecen control total sobre su información</li>
              <li>La privacidad no debería ser un privilegio de pago</li>
              <li>La seguridad mejora cuando los datos no viajan por internet</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Nuestro Compromiso</h2>
            <p className="text-slate-600 leading-relaxed mb-6">
              Seguimos comprometidos con mejorar continuamente ByeBut basándonos en el feedback de las familias que usan nuestra aplicación. Nosotros también somos padres, y entendemos los desafíos reales de criar hijos en la era digital.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Contacto</h2>
            <p className="text-slate-600 leading-relaxed">
              ¿Quieres saber más sobre nosotros? Contáctanos en <a href="mailto:hello@byebut.com" className="text-blue-600 hover:underline">hello@byebut.com</a>
            </p>
          </div>
        </div>
      </div>
      <Footer />
    </main>
  );
}