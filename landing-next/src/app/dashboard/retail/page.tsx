'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function RetailPage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'retail',
        title: 'Hub Retail & Comercio',
        subtitle: 'Sucursales, inventario, punto de venta y eficiencia en locales comerciales.',
        itemLabel: 'Sucursales & Catálogo',
        categories: [
          { value: 'sucursal', label: 'Sucursal' },
          { value: 'producto', label: 'Producto / SKU' },
          { value: 'campana', label: 'Campaña en tienda' },
        ],
        forecastDomain: 'Shopping',
        forecastTitle: 'Proyección de Demanda Retail',
        forecastFeatures: { tickets_dia: 150, ticket_promedio: 45, stock_rotacion: 4 },
        specificsVertical: 'retail',
        monetizationNote: 'Planes para comercios y cadenas disponibles en /pricing.',
      }}
    />
  );
}
