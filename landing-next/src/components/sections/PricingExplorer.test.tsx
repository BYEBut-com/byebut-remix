// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PricingExplorer } from './PricingExplorer';

describe('PricingExplorer render', () => {
  it('renders family plans by default', () => {
    render(<PricingExplorer segment={null} />);
    expect(screen.getByText('Pro Balance')).toBeTruthy();
    expect(screen.getByText('Hogar Plus')).toBeTruthy();
    expect(screen.getAllByText('$35').length).toBeGreaterThan(0);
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
