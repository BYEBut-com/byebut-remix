import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CorporateLanding from '../../components/CorporateLanding';

describe('CorporateLanding', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('Rendering', () => {
    it('should render hero section with corporate messaging', () => {
      render(<CorporateLanding />);
      
      const heading = screen.getByRole('heading', { level: 1 });
      expect(heading).toBeInTheDocument();
    });

    it('should render main heading text', () => {
      render(<CorporateLanding />);

      // Check for corporate wellbeing messaging
      const allText = screen.getAllByText(/bienestar|empresas/i);
      expect(allText.length).toBeGreaterThan(0);
    });

    it('should render contact form', () => {
      render(<CorporateLanding />);

      // Look for form elements
      const inputs = screen.queryAllByRole('textbox');
      expect(inputs.length).toBeGreaterThan(0);
    });

    it('should render demo request button', () => {
      render(<CorporateLanding />);

      const buttons = screen.getAllByRole('button');
      const demoButton = buttons.find(btn => 
        btn.textContent?.includes('Demo') || btn.textContent?.includes('Solicitar')
      );
      expect(demoButton).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('should have H1 heading', () => {
      render(<CorporateLanding />);

      const h1s = screen.getAllByRole('heading', { level: 1 });
      expect(h1s.length).toBeGreaterThanOrEqual(1);
    });

    it('should have aria-labels on some buttons', () => {
      render(<CorporateLanding />);

      const buttons = screen.getAllByRole('button');
      const labeledButtons = buttons.filter((btn) => btn.hasAttribute('aria-label'));
      
      expect(labeledButtons.length).toBeGreaterThan(0);
    });
  });

  describe('SEO', () => {
    it('should set meta title', () => {
      render(<CorporateLanding />);

      expect(document.title).toContain('ByeBut');
    });

    it('should have canonical URL', () => {
      render(<CorporateLanding />);

      const canonical = document.querySelector('link[rel="canonical"]');
      expect(canonical).toBeInTheDocument();
    });

    it('should have Schema.org data', () => {
      const { container } = render(<CorporateLanding />);

      const schemaScripts = container.querySelectorAll('script[type="application/ld+json"]');
      expect(schemaScripts.length).toBeGreaterThan(0);
    });
  });

  describe('Responsive Design', () => {
    it('should render on desktop', () => {
      Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1920 });
      const { container } = render(<CorporateLanding />);
      expect(container).toBeInTheDocument();
    });

    it('should render on mobile', () => {
      Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 375 });
      const { container } = render(<CorporateLanding />);
      expect(container).toBeInTheDocument();
    });
  });
});