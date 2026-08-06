const links = [
  { label: "Home", href: "/" },
  { label: "Privacidad", href: "/privacy" },
  { label: "Términos de Servicio", href: "/terms" },
  { label: "Seguridad", href: "/security" },
  { label: "Contacto", href: "/contact" },
  { label: "Press Kit", href: "/press" },
];

export function Footer() {
  return (
    <footer className="bg-gray-900 text-white py-10 text-center">
      <div className="max-w-6xl mx-auto px-5">
        <nav
          className="flex justify-center flex-wrap gap-7 mb-7"
          aria-label="Footer"
        >
          {links.map(({ label, href }) => (
            <a
              key={label}
              href={href}
              className="text-gray-300 no-underline text-sm hover:text-white transition-colors"
            >
              {label}
            </a>
          ))}
        </nav>

        <div className="border-t border-gray-700 pt-5 text-gray-400 text-sm space-y-2">
          <p>&copy; 2026 ByeBut Remix. Todos los derechos reservados.</p>
          <p>Diseñado con ❤️ en Montevideo, Uruguay</p>
        </div>
      </div>
    </footer>
  );
}
