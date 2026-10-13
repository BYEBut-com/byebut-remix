'use client';

import React from 'react';
import { Button } from '@/components/atoms/Button';
import { Card } from '@/components/atoms/Card';
import { Badge } from '@/components/atoms/Badge';
import { Input } from '@/components/atoms/Input';
import { Icon } from '@/components/atoms/Icon';
import { PanelHeader } from '@/components/molecules/PanelHeader';
import { StatusIndicator } from '@/components/molecules/StatusIndicator';
import { DataMetric } from '@/components/molecules/DataMetric';
import { useTheme } from '@/hooks/useTheme';
import { Play, Settings, AlertCircle, CheckCircle2, RotateCw } from 'lucide-react';

/**
 * Component Library - Demostración de todos los componentes atómicos y moléculas
 *
 * Ruta: /ide/component-library
 */
export default function ComponentLibraryPage() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-bg-base text-text-primary p-lg">
      <div className="max-w-6xl mx-auto space-y-3xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-lg">
          <div>
            <h1 className="text-4xl font-bold mb-md">Librería de Componentes</h1>
            <p className="text-text-secondary">Design System v1 - ByeBut IDE</p>
          </div>
          <Button
            variant="secondary"
            size="md"
            onClick={toggleTheme}
            icon={<Settings className="w-4 h-4" />}
          >
            Tema: {theme}
          </Button>
        </div>

        {/* Section: Buttons */}
        <section className="space-y-lg">
          <h2 className="text-2xl font-semibold">Botones</h2>
          <Card title="Button Variants">
            <div className="space-y-md">
              <div className="flex flex-wrap gap-md">
                <Button variant="primary">Primary</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger">Danger</Button>
              </div>
              <div className="flex flex-wrap gap-md">
                <Button size="sm">Small</Button>
                <Button size="md">Medium</Button>
                <Button size="lg">Large</Button>
              </div>
              <div className="flex flex-wrap gap-md">
                <Button loading>Loading</Button>
                <Button disabled>Disabled</Button>
                <Button icon={<Play className="w-4 h-4" />}>Con ícono</Button>
              </div>
            </div>
          </Card>
        </section>

        {/* Section: Cards */}
        <section className="space-y-lg">
          <h2 className="text-2xl font-semibold">Tarjetas</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-lg">
            <Card title="Tarjeta Simple" subtitle="Con glassmorphism">
              Contenido de prueba dentro de la tarjeta
            </Card>
            <Card
              title="Tarjeta Animada"
              animated
              actions={<Button size="sm" variant="ghost">Acción</Button>}
            >
              Esta tarjeta entra con fade-in animation
            </Card>
          </div>
        </section>

        {/* Section: Badges */}
        <section className="space-y-lg">
          <h2 className="text-2xl font-semibold">Insignias</h2>
          <Card title="Badge Colors & Sizes">
            <div className="space-y-md">
              <div className="flex flex-wrap gap-md">
                <Badge color="success">Success</Badge>
                <Badge color="warning">Warning</Badge>
                <Badge color="danger">Danger</Badge>
                <Badge color="info">Info</Badge>
                <Badge color="primary">Primary</Badge>
                <Badge color="neutral">Neutral</Badge>
              </div>
              <div className="flex flex-wrap gap-md">
                <Badge size="sm">Small</Badge>
                <Badge size="md">Medium</Badge>
                <Badge size="lg">Large</Badge>
              </div>
              <div className="flex flex-wrap gap-md">
                <Badge icon={<CheckCircle2 className="w-3 h-3" />}>Con ícono</Badge>
              </div>
            </div>
          </Card>
        </section>

        {/* Section: Inputs */}
        <section className="space-y-lg">
          <h2 className="text-2xl font-semibold">Inputs</h2>
          <Card title="Input Fields">
            <div className="space-y-md">
              <Input label="Input básico" placeholder="Escribe algo..." />
              <Input
                label="Input con error"
                placeholder="Campo con error"
                error="Este campo es requerido"
              />
              <Input
                label="Input con prefijo"
                prefix="@"
                placeholder="username"
              />
              <Input
                label="Input con sufijo"
                suffix="€"
                placeholder="0.00"
              />
            </div>
          </Card>
        </section>

        {/* Section: Icons */}
        <section className="space-y-lg">
          <h2 className="text-2xl font-semibold">Íconos</h2>
          <Card title="Icon Sizes & Colors">
            <div className="space-y-md">
              <div className="flex flex-wrap gap-lg items-center">
                <Icon icon={Play} size="xs" />
                <Icon icon={Play} size="sm" />
                <Icon icon={Play} size="md" />
                <Icon icon={Play} size="lg" />
                <Icon icon={Play} size="xl" />
              </div>
              <div className="flex flex-wrap gap-lg items-center">
                <Icon icon={AlertCircle} color="danger" size="lg" />
                <Icon icon={CheckCircle2} color="success" size="lg" />
                <Icon icon={RotateCw} color="primary" size="lg" />
                <Icon icon={RotateCw} color="primary" size="lg" animated />
              </div>
            </div>
          </Card>
        </section>

        {/* Section: Molecules */}
        <section className="space-y-lg">
          <h2 className="text-2xl font-semibold">Moléculas</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-lg">
            <Card>
              <PanelHeader
                title="Panel Header"
                subtitle="Con badge de estado"
                status="running"
                icon={<Play className="w-5 h-5" />}
              />
            </Card>
            <Card>
              <div className="p-md">
                <StatusIndicator
                  status="success"
                  label="Procesamiento completado"
                  details="Finalizó en 2.3 segundos"
                />
              </div>
            </Card>
          </div>
          <Card title="Data Metrics">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-lg">
              <DataMetric
                label="CPU Usage"
                value={45}
                unit="%"
                trend="down"
                trendValue="-5% vs ayer"
              />
              <DataMetric
                label="Memory"
                value={2.3}
                unit="GB"
                trend="up"
                trendValue="+12% vs ayer"
              />
              <DataMetric label="Predictions" value={1024} loading={false} />
              <DataMetric label="Latency" value={142} unit="ms" />
            </div>
          </Card>
        </section>

        {/* Section: Colors & Animations */}
        <section className="space-y-lg">
          <h2 className="text-2xl font-semibold">Colores & Animaciones</h2>
          <Card title="Semantic Colors">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-md">
              <div className="h-20 rounded-lg bg-primary" />
              <div className="h-20 rounded-lg bg-accent" />
              <div className="h-20 rounded-lg bg-success" />
              <div className="h-20 rounded-lg bg-warning" />
              <div className="h-20 rounded-lg bg-danger" />
              <div className="h-20 rounded-lg bg-info" />
            </div>
          </Card>
          <Card title="Animations">
            <div className="space-y-md">
              <div className="flex gap-lg items-center">
                <div className="w-12 h-12 bg-primary rounded animate-fade-in" />
                <span className="text-sm">fade-in</span>
              </div>
              <div className="flex gap-lg items-center">
                <div className="w-12 h-12 bg-accent rounded animate-pulse" />
                <span className="text-sm">pulse</span>
              </div>
              <div className="flex gap-lg items-center">
                <div className="w-12 h-12 border-2 border-primary rounded animate-spin" />
                <span className="text-sm">spin</span>
              </div>
            </div>
          </Card>
        </section>

        {/* Footer */}
        <div className="border-t border-border-light pt-lg text-center text-sm text-text-secondary">
          <p>Design System v1 - Tema actual: {theme}</p>
          <p className="mt-sm">Ver archivo: src/config/design-tokens.ts</p>
        </div>
      </div>
    </div>
  );
}
