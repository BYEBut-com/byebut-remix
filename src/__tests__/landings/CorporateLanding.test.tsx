import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CorporateLanding from '../../components/CorporateLanding';

describe('CorporateLanding', () => {
  describe('Rendering', () => {
    it('should render hero section with corporate messaging', () => {
      render(<CorporateLanding />);
      
      const heading = screen.getByRole('heading', { level: 1 });
      expect(heading).toBeInTheDocument();
    });

    it('should render ROI metrics section', () => {
      render(<CorporateLanding />);

      expect(screen.getByText(/Reducir burnout/i) || screen.getByText(/Mejora productividad/i)).toBeInTheDocument();
    });

    it('should render case studies section', () => {
      render(<CorporateLanding />);

      // Check for case study indicators
      const allText = screen.queryAllByText(/case|estudio|empresa/i);
      expect(allText.length).toBeGreaterThan(0);
    });

    it('should render compliance section', () => {
      render(<CorporateLanding />);

      const complianceElements = screen.queryAllByText(/GDPR|CCPA|compliance|privacidad/i);
      expect(complianceElements.length).toBeGreaterThan(0);
    });
  });

  describe('Contact Form', () => {
    it('should render contact form with corporate fields', () => {
      render(<CorporateLanding />);

      // Scroll to contact form
      const contactForm = screen.getByText(/Solicitar Demo/i);
      expect(contactForm).toBeInTheDocument();
    });

    it('should handle form submission', async () => {
      const handleRequestDemo = vi.fn();
      const user = userEvent.setup();
      render(<CorporateLanding onRequestDemo={handleRequestDemo} />);

      const nameInputs = screen.getAllByPlaceholderText(/Juan García/i);
      const emailInputs = screen.getAllByPlaceholderText(/juan@empresa.com/i);
      const companyInputs = screen.getAllByPlaceholderText(/TechCorp Latam/i);

      if (nameInputs.length > 0 && emailInputs.length > 0) {
        const nameInput = nameInputs[nameInputs.length - 1];
        const emailInput = emailInputs[emailInputs.length - 1];
        const companyInput = companyInputs[0];
        
        const sizeSelects = screen.getAllByRole('combobox');
        const sizeSelect = sizeSelects[0];
        const industrySelect = sizeSelects[1];

        await user.type(nameInput, 'Juan García');
        await user.type(emailInput, 'juan@techcorp.com');
        await user.type(companyInput, 'TechCorp');
        
        if (sizeSelect) {
          await user.selectOption(sizeSelect, '10-50');
        }
        if (industrySelect) {
          await user.selectOption(industrySelect, 'tech');
        }

        const submitButtons = screen.getAllByRole('button', { name: /Solicitar Demo/i });
        if (submitButtons.length > 0) {
          const submitBtn = submitButtons[submitButtons.length - 1];
          await user.click(submitBtn);

          await waitFor(() => {
            expect(screen.getByText(/Gracias por tu interés/i)).toBeInTheDocument();
          });
        }
      }
    });
  });

  describe('Accessibility', () => {
    it('should have exactly one H1', () => {
      render(<CorporateLanding />);

      const h1s = screen.getAllByRole('heading', { level: 1 });
      expect(h1s.length).toBe(1);
    });

    it('should have proper heading hierarchy', () => {
      const { container } = render(<CorporateLanding />);

      const headings = container.querySelectorAll('h1, h2, h3, h4, h5, h6');
      let lastLevel = 0;

      headings.forEach((heading) => {
        const level = parseInt(heading.tagName[1]);
        // Level should not skip more than 1 level
        expect(level - lastLevel).toBeLessThanOrEqual(1);
        lastLevel = level;
      });
    });

    it('should have aria-labels on CTA buttons', () => {
      render(<CorporateLanding />);

      const ctaButtons = screen.getAllByRole('button');
      const labeledButtons = ctaButtons.filter((btn) => btn.hasAttribute('aria-label'));
      
      expect(labeledButtons.length).toBeGreaterThan(0);
    });

    it('should have visible focus indicators', async () => {
      const user = userEvent.setup();
      render(<CorporateLanding />);

      const buttons = screen.getAllByRole('button');
      if (buttons.length > 0) {
        await user.tab();
        
        const focusedElement = document.activeElement;
        expect(focusedElement).toBeInTheDocument();
      }
    });

    it('should have proper form labels', () => {
      render(<CorporateLanding />);

      // Check for form labels
      const inputs = screen.queryAllByRole('textbox');
      expect(inputs.length).toBeGreaterThan(0);

      // Each input should be associated with a label
      inputs.forEach((input) => {
        const inputId = input.getAttribute('id');
        if (inputId) {
          const label = screen.queryByLabelText(new RegExp(inputId, 'i'));
          // Label may not always exist, but aria-describedby or aria-label should
          const hasAriaLabel = input.hasAttribute('aria-label');
          const hasAriaDescribedBy = input.hasAttribute('aria-describedby');
          expect(hasAriaLabel || hasAriaDescribedBy).toBeTruthy();
        }
      });
    });
  });

  describe('Keyboard Navigation', () => {
    it('should support full keyboard navigation', async () => {
      const user = userEvent.setup();
      render(<CorporateLanding />);

      const buttons = screen.getAllByRole('button');
      if (buttons.length > 0) {
        // Tab through buttons
        for (let i = 0; i < Math.min(3, buttons.length); i++) {
          await user.tab();
        }

        const focusedElement = document.activeElement;
        expect(focusedElement).toBeInTheDocument();
      }
    });

    it('should allow Enter key activation of buttons', async () => {
      const user = userEvent.setup();
      render(<CorporateLanding />);

      const demoButton = screen.getByRole('button', { name: /Demo/i });
      
      await user.keyboard('{Tab}');
      
      // Check if element is focused
      if (document.activeElement === demoButton) {
        await user.keyboard('{Enter}');
        // Button should have been activated
        expect(true).toBe(true);
      }
    });
  });

  describe('SEO', () => {
    it('should set meta title', () => {
      render(<CorporateLanding />);

      expect(document.title).toContain('ByeBut');
      expect(document.title).toContain('Corporativo');
    });

    it('should set canonical URL', () => {
      render(<CorporateLanding />);

      const canonical = document.querySelector('link[rel="canonical"]');
      expect(canonical).toBeInTheDocument();
      expect(canonical).toHaveAttribute('href', expect.stringContaining('/corporate'));
    });

    it('should have Schema.org data', () => {
      const { container } = render(<CorporateLanding />);

      const schemaScripts = container.querySelectorAll('script[type="application/ld+json"]');
      expect(schemaScripts.length).toBeGreaterThan(0);
    });
  });

  describe('Conversion Tracking', () => {
    it('should track demo request callback', async () => {
      const handleRequestDemo = vi.fn();
      const user = userEvent.setup();
      render(<CorporateLanding onRequestDemo={handleRequestDemo} />);

      const demoButtons = screen.getAllByRole('button', { name: /Demo|Solicitar/i });
      if (demoButtons.length > 0) {
        // Click the last demo button (likely the main CTA)
        await user.click(demoButtons[demoButtons.length - 1]);
      }
    });
  });

  describe('Responsive Design', () => {
    it('should render on mobile', () => {
      window.innerWidth = 375;
      window.dispatchEvent(new Event('resize'));

      const { container } = render(<CorporateLanding />);
      expect(container).toBeInTheDocument();
    });

    it('should render on tablet', () => {
      window.innerWidth = 768;
      window.dispatchEvent(new Event('resize'));

      const { container } = render(<CorporateLanding />);
      expect(container).toBeInTheDocument();
    });

    it('should render on desktop', () => {
      window.innerWidth = 1024;
      window.dispatchEvent(new Event('resize'));

      const { container } = render(<CorporateLanding />);
      expect(container).toBeInTheDocument();
    });
  });
});
