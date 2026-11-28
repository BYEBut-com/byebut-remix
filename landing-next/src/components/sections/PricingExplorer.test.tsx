// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PricingExplorer } from './PricingExplorer';

describe('PricingExplorer render', () => {
  it('renders family plans by default', () => {
    render(<PricingExplorer segment={null} />);
    // Precios reales del SSOT @byebut/pricing (FAMILY_PRICING):
    // Básico $6.99/mes, Premium Familiar $9.99/mes.
    expect(screen.getByText('Básico')).toBeTruthy();
    expect(screen.getByText('Premium Familiar')).toBeTruthy();
    expect(screen.getByText('$6.99')).toBeTruthy();
    expect(screen.getByText('$9.99')).toBeTruthy();
  });
  it('renders organizations tables for enterprise segment', () => {
    render(<PricingExplorer segment="enterprise" />);
    expect(screen.getByText('Plan por persona')).toBeTruthy();
    expect(screen.getByText('Starter')).toBeTruthy();
  });
  it('renders schools plans', () => {
    render(<PricingExplorer segment="schools" />);
    expect(screen.getAllByText('por alumno/año').length).toBeGreaterThan(0);
  });
});
