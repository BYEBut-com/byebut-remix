'use client';

import Link from 'next/link';
import { Stethoscope, ArrowRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export default function HealthcareDepartmentsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Departamentos</h1>
        <p className="text-muted-foreground">
          Servicios clínicos, quirófanos y distribución de personal de salud
        </p>
      </div>

      <Card>
        <CardContent className="py-10 text-center space-y-3">
          <Stethoscope className="w-10 h-10 text-cyan-400 mx-auto" />
          <h2 className="text-lg font-semibold">Módulo en preparación</h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            La gestión de departamentos de salud se habilita cuando la institución configure sus
            servicios y profesionales. Mientras tanto podés ver las métricas generales del sector.
          </p>
          <Link
            href="/dashboard/healthcare"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-sm font-semibold hover:bg-cyan-400 transition-colors"
          >
            Ver dashboard de salud
            <ArrowRight className="w-4 h-4" />
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
