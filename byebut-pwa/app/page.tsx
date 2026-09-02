'use client';

import Link from 'next/link';

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-gray-900">ByeBut</h1>
          <p className="mt-2 text-lg text-gray-600">Control parental para familias</p>
        </div>

        <div className="mt-8 space-y-4">
          <Link
            href="/login"
            className="block w-full rounded-lg bg-blue-600 py-3 px-4 text-center font-semibold text-white hover:bg-blue-700 transition"
          >
            Iniciar Sesión
          </Link>
          <Link
            href="/register"
            className="block w-full rounded-lg bg-gray-200 py-3 px-4 text-center font-semibold text-gray-900 hover:bg-gray-300 transition"
          >
            Registrarse
          </Link>
        </div>

        <div className="mt-4 text-center text-sm text-gray-500">
          <p>PWA versión 1.0 - Desarrollo en progreso</p>
        </div>
      </div>
    </div>
  );
}
