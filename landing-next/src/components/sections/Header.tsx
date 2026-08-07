import Link from "next/link";
import { Button } from "@/components/ui/Button";

export function Header() {
  return (
    <header className="bg-white sticky top-0 z-50 shadow-sm">
      <div className="max-w-6xl mx-auto px-5 py-5 flex justify-between items-center">
        {/* Logo */}
        <Link
          href="/"
          className="flex items-center gap-2.5 text-2xl font-bold text-gray-900 no-underline"
          aria-label="ByeBut - Inicio"
        >
          <svg
            viewBox="0 0 100 100"
            xmlns="http://www.w3.org/2000/svg"
            className="w-8 h-8"
            aria-hidden="true"
          >
            <circle
              cx="50"
              cy="50"
              r="45"
              fill="none"
              stroke="#3B82F6"
              strokeWidth="3"
            />
            <path
              d="M35 50 L45 60 L65 40"
              stroke="#3B82F6"
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          ByeBut
        </Link>

        {/* Nav */}
        <nav className="flex gap-7 items-center" aria-label="Navegación principal">
          <a
            href="#problema"
            className="text-gray-900 no-underline text-sm hover:text-blue-500 transition-colors"
          >
            Problema
          </a>
          <a
            href="#solucion"
            className="text-gray-900 no-underline text-sm hover:text-blue-500 transition-colors"
          >
            Solución
          </a>
          <a
            href="#features"
            className="text-gray-900 no-underline text-sm hover:text-blue-500 transition-colors"
          >
            Features
          </a>
          <a
            href="#pricing"
            className="text-gray-900 no-underline text-sm hover:text-blue-500 transition-colors"
          >
            Precios
          </a>
          <a
            href="#faq"
            className="text-gray-900 no-underline text-sm hover:text-blue-500 transition-colors"
          >
            FAQ
          </a>
          <Button size="sm">Empezar gratis</Button>
        </nav>
      </div>
    </header>
  );
}
