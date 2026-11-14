'use client';

import Link from 'next/link';
import { Building, ArrowRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export default function OfficeDashboard() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard Oficina</h1>
        <p className="text-muted-foreground">
          Productividad, bienestar laboral y eficiencia energética del espacio de trabajo
        </p>
      </div>

      <Card>
        <CardContent className="py-10 text-center space-y-3">
          <Building className="w-10 h-10 text-cyan-400 mx-auto" />
          <h2 className="text-lg font-semibold">Módulo en preparación</h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            El panel de oficina se habilita cuando la organización vincule sus espacios y
            dispositivos. No mostramos métricas de ejemplo.
          </p>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-sm font-semibold hover:bg-cyan-400 transition-colors"
          >
            Volver al dashboard
            <ArrowRight className="w-4 h-4" />
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
