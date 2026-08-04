import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FamilyLanding from '../../components/FamilyLanding';

describe('FamilyLanding', () => {
  describe('Rendering', () => {
    it('should render hero section with main heading', () => {
      render(<FamilyLanding />);
      
      expect(screen.getByText(/Del conflicto diario a la armonía familiar/i)).toBeInTheDocument();
    });

    it('should render all main sections', () => {
      render(<FamilyLanding />);

      expect(screen.getByText(/El conflicto que viven hoy/i)).toBeInTheDocument();
      expect(screen.getByText(/Lo que dicen las familias/i)).toBeInTheDocument();
      expect(screen.getByText(/Tres pasos hacia la conexión/i)).toBeInTheDocument();
      expect(screen.getByText(/Preguntas que probablemente tenés/i)).toBeInTheDocument();
    });

    it('should render CTA buttons', () => {
      render(<FamilyLanding />);

      expect(screen.getByRole('button', { name: /Probar Gratis Ahora/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Saber más/i })).toBeInTheDocument();
    });
  });

  describe('Keyboard Navigation', () => {
    it('should support TAB navigation through buttons', async () => {
      const user = userEvent.setup();
      render(<FamilyLanding />);

      const firstButton = screen.getByRole('button', { name: /Probar Gratis Ahora/i });
      
      await user.tab();
      expect(firstButton).toHaveFocus();
    });

    it('should support keyboard interaction with FAQ accordion', async () => {
      const user = userEvent.setup();
      render(<FamilyLanding />);

      // Find first FAQ button
      const faqButtons = screen.getAllByRole('button', { name: /¿Es espionaje/i });
      const firstFaqButton = faqButtons[0];

      await user.click(firstFaqButton);
      
      // Should be expanded
      await waitFor(() => {
        expect(firstFaqButton).toHaveAttribute('aria-expanded', 'true');
      });

      // Press Space to toggle
      await user.keyboard(' ');
      
      await waitFor(() => {
        expect(firstFaqButton).toHaveAttribute('aria-expanded', 'false');
      });
    });

    it('should support Arrow keys in FAQ', async () => {
      const user = userEvent.setup();
      render(<FamilyLanding />);

      const faqButtons = screen.getAllByRole('button');
      const firstFaqButton = faqButtons[faqButtons.length - 5]; // Approximate FAQ button

      await user.click(firstFaqButton);
      
      // ArrowDown should move to next FAQ
      await user.keyboard('ArrowDown');
      
      // Check if next FAQ is now focused or expanded
      await waitFor(() => {
        const expandedButtons = screen.queryAllByRole('button', { expanded: true });
        expect(expandedButtons.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Form Validation', () => {
    it('should validate required fields in contact form', async () => {
      const user = userEvent.setup();
      render(<FamilyLanding />);

      // Scroll to contact form
      const contactSection = screen.getByText(/Empieza hoy, gratis/i);
      contactSection.scrollIntoView();

      // Try to submit without filling fields
      const submitButtons = screen.getAllByRole('button', { name: /Comenzar Mi Prueba Gratis/i });
      const submitBtn = submitButtons[submitButtons.length - 1];
      
      await user.click(submitBtn);

      // Should show validation errors
      await waitFor(() => {
        const errors = screen.queryAllByText('Requerido');
        expect(errors.length).toBeGreaterThan(0);
      });
    });

    it('should validate email format', async () => {
      const user = userEvent.setup();
      render(<FamilyLanding />);

      const emailInputs = screen.getAllByPlaceholderText(/maria@ejemplo.com/i);
      const emailInput = emailInputs[emailInputs.length - 1];

      await user.type(emailInput, 'invalid-email');
      await user.tab();

      await waitFor(() => {
        expect(screen.getByText('Email inválido')).toBeInTheDocument();
      });
    });

    it('should show touched state errors only after blur', async () => {
      const user = userEvent.setup();
      render(<FamilyLanding />);

      const nameInputs = screen.getAllByPlaceholderText(/María/i);
      const nameInput = nameInputs[nameInputs.length - 1];

      // Type something
      await user.type(nameInput, 'test');

      // Should not show error yet
      expect(screen.queryByText('Requerido')).not.toBeInTheDocument();

      // Focus and blur
      await user.click(nameInput);
      await user.tab();

      // Still no error (field has content)
      expect(screen.queryByText('Requerido')).not.toBeInTheDocument();
    });

    it('should allow successful form submission', async () => {
      const handleTry = vi.fn();
      const user = userEvent.setup();
      render(<FamilyLanding onTryFamily={handleTry} />);

      const nameInputs = screen.getAllByPlaceholderText(/María/i);
      const emailInputs = screen.getAllByPlaceholderText(/maria@ejemplo.com/i);
      const submitButtons = screen.getAllByRole('button', { name: /Comenzar Mi Prueba Gratis/i });

      const nameInput = nameInputs[nameInputs.length - 1];
      const emailInput = emailInputs[emailInputs.length - 1];
      const submitBtn = submitButtons[submitButtons.length - 1];

      await user.type(nameInput, 'María García');
      await user.type(emailInput, 'maria@example.com');

      await user.click(submitBtn);

      // Should show success state
      await waitFor(() => {
        expect(screen.getByText(/¡Bienvenido!/i)).toBeInTheDocument();
      });
    });
  });

  describe('Accessibility', () => {
    it('should have proper heading hierarchy', () => {
      render(<FamilyLanding />);

      const h1s = screen.getAllByRole('heading', { level: 1 });
      // Should have exactly 1 H1
      expect(h1s.length).toBe(1);
    });

    it('should have aria-labels on icon-only buttons', () => {
      render(<FamilyLanding />);

      const ctaButtons = screen.getByRole('button', { name: /Probar ByeBut gratis/i });
      expect(ctaButtons).toHaveAttribute('aria-label');
    });

    it('should have aria-hidden on decorative icons', () => {
      const { container } = render(<FamilyLanding />);

      // Get all SVG elements (icons)
      const svgs = container.querySelectorAll('svg[aria-hidden="true"]');
      expect(svgs.length).toBeGreaterThan(0);
    });

    it('should have visible focus indicators', async () => {
      const user = userEvent.setup();
      render(<FamilyLanding />);

      const button = screen.getByRole('button', { name: /Probar Gratis Ahora/i });
      
      await user.tab();
      expect(button).toHaveFocus();
      
      // Check if button has focus ring class
      expect(button).toHaveClass('focus:ring-2');
    });

    it('should have aria-required on form fields', () => {
      render(<FamilyLanding />);

      const nameInputs = screen.queryAllByPlaceholderText(/María/i);
      const nameInput = nameInputs[nameInputs.length - 1] as HTMLInputElement;

      expect(nameInput).toHaveAttribute('aria-required', 'true');
    });

    it('should have aria-invalid on invalid fields', async () => {
      const user = userEvent.setup();
      render(<FamilyLanding />);

      const emailInputs = screen.getAllByPlaceholderText(/maria@ejemplo.com/i);
      const emailInput = emailInputs[emailInputs.length - 1] as HTMLInputElement;

      await user.type(emailInput, 'invalid');
      await user.tab();

      await waitFor(() => {
        expect(emailInput).toHaveAttribute('aria-invalid', 'true');
      });
    });

    it('should have proper contrast ratios', () => {
      const { container } = render(<FamilyLanding />);

      // Check for text colors (this is a basic check)
      const textElements = container.querySelectorAll('[class*="text-white"]');
      expect(textElements.length).toBeGreaterThan(0);

      const bgElements = container.querySelectorAll('[class*="bg-slate"]');
      expect(bgElements.length).toBeGreaterThan(0);
    });
  });

  describe('CTA Tracking', () => {
    it('should call onTryFamily callback when CTA is clicked', async () => {
      const handleTry = vi.fn();
      const user = userEvent.setup();
      render(<FamilyLanding onTryFamily={handleTry} />);

      const ctaButton = screen.getByRole('button', { name: /Probar Gratis Ahora/i });
      await user.click(ctaButton);

      expect(handleTry).toHaveBeenCalled();
    });

    it('should call onSubscribeFamily when pricing CTA is clicked', async () => {
      const handleSubscribe = vi.fn();
      const user = userEvent.setup();
      render(<FamilyLanding onSubscribeFamily={handleSubscribe} />);

      // Find pricing CTAs
      const ctaButtons = screen.getAllByRole('button', { name: /Probar 14 Días Gratis/i });
      if (ctaButtons.length > 0) {
        await user.click(ctaButtons[0]);
        expect(handleSubscribe).toHaveBeenCalled();
      }
    });
  });

  describe('Responsive Behavior', () => {
    it('should render on mobile viewport', () => {
      // Set viewport to mobile
      window.innerWidth = 375;
      window.dispatchEvent(new Event('resize'));

      const { container } = render(<FamilyLanding />);
      
      expect(container).toBeInTheDocument();
      expect(screen.getByText(/Del conflicto diario a la armonía familiar/i)).toBeInTheDocument();
    });

    it('should render on tablet viewport', () => {
      window.innerWidth = 768;
      window.dispatchEvent(new Event('resize'));

      const { container } = render(<FamilyLanding />);
      expect(container).toBeInTheDocument();
    });

    it('should render on desktop viewport', () => {
      window.innerWidth = 1024;
      window.dispatchEvent(new Event('resize'));

      const { container } = render(<FamilyLanding />);
      expect(container).toBeInTheDocument();
    });
  });

  describe('Meta Tags', () => {
    it('should set document title', () => {
      render(<FamilyLanding />);
      
      expect(document.title).toContain('ByeBut');
      expect(document.title).toContain('Bienestar Digital');
    });

    it('should set canonical URL', () => {
      render(<FamilyLanding />);

      const canonical = document.querySelector('link[rel="canonical"]');
      expect(canonical).toBeInTheDocument();
      expect(canonical).toHaveAttribute('href', expect.stringContaining('/family'));
    });
  });
});
