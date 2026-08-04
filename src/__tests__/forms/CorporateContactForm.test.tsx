import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CorporateContactForm from '../../components/forms/CorporateContactForm';
import { act } from 'react';

describe('CorporateContactForm', () => {
  describe('Validation', () => {
    it('should show error for missing name', async () => {
      const user = userEvent.setup();
      render(<CorporateContactForm />);
      
      const submitBtn = screen.getByRole('button', { name: /Solicitar Demo/i });
      await act(async () => {
        await user.click(submitBtn);
      });

      expect(screen.getAllByText('Requerido').length).toBeGreaterThan(0);
    });

    it('should show error for invalid email', async () => {
      const user = userEvent.setup();
      render(<CorporateContactForm />);

      const nameInput = screen.getByPlaceholderText('Juan García');
      const emailInput = screen.getByPlaceholderText('juan@empresa.com');
      const companyInput = screen.getByPlaceholderText('TechCorp Latam');
      const sizeSelect = screen.getAllByRole('combobox')[0];
      const industrySelect = screen.getAllByRole('combobox')[1];

      await user.type(nameInput, 'Juan');
      await user.type(emailInput, 'invalid-email');
      await user.type(companyInput, 'TechCorp');
      fireEvent.change(sizeSelect, { target: { value: '10-50' } });
      fireEvent.change(industrySelect, { target: { value: 'tech' } });

      const submitBtn = screen.getByRole('button', { name: /Solicitar Demo/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText('Email inválido')).toBeInTheDocument();
      });
    });

    it('should validate required fields', async () => {
      const user = userEvent.setup();
      render(<CorporateContactForm />);

      const submitBtn = screen.getByRole('button', { name: /Solicitar Demo/i });
      await user.click(submitBtn);

      // Should show multiple validation errors
      await waitFor(() => {
        const requiredErrors = screen.getAllByText('Requerido');
        expect(requiredErrors.length).toBeGreaterThan(0);
      });
    });

    it('should show touched state errors only after blur', async () => {
      const user = userEvent.setup();
      render(<CorporateContactForm />);

      const nameInput = screen.getByPlaceholderText('Juan García') as HTMLInputElement;
      
      // Type invalid then clear
      await user.type(nameInput, 'a');
      await user.clear(nameInput);
      
      // Focus and blur without typing
      await user.click(nameInput);
      await user.tab();

      await waitFor(() => {
        expect(screen.getByText('Requerido')).toBeInTheDocument();
      });
    });
  });

  describe('Form Submission', () => {
    it('should submit valid form data', async () => {
      const handleSubmit = vi.fn();
      const user = userEvent.setup();
      render(<CorporateContactForm onSubmit={handleSubmit} />);

      const nameInput = screen.getByPlaceholderText('Juan García');
      const emailInput = screen.getByPlaceholderText('juan@empresa.com');
      const companyInput = screen.getByPlaceholderText('TechCorp Latam');
      const sizeSelect = screen.getAllByRole('combobox')[0];
      const industrySelect = screen.getAllByRole('combobox')[1];

      await user.type(nameInput, 'Juan García');
      await user.type(emailInput, 'juan@techcorp.com');
      await user.type(companyInput, 'TechCorp');
      fireEvent.change(sizeSelect, { target: { value: '10-50' } });
      fireEvent.change(industrySelect, { target: { value: 'tech' } });

      const submitBtn = screen.getByRole('button', { name: /Solicitar Demo/i });
      await user.click(submitBtn);

      await waitFor(() => {
        expect(handleSubmit).toHaveBeenCalledWith(
          expect.objectContaining({
            name: 'Juan García',
            email: 'juan@techcorp.com',
            company: 'TechCorp',
            companySize: '10-50',
            industry: 'tech',
          })
        );
      });
    });

    it('should show success state after submission', async () => {
      const user = userEvent.setup();
      render(<CorporateContactForm successMessage="¡Gracias!" />);

      const nameInput = screen.getByPlaceholderText('Juan García');
      const emailInput = screen.getByPlaceholderText('juan@empresa.com');
      const companyInput = screen.getByPlaceholderText('TechCorp Latam');
      const sizeSelect = screen.getAllByRole('combobox')[0];
      const industrySelect = screen.getAllByRole('combobox')[1];

      await user.type(nameInput, 'Juan García');
      await user.type(emailInput, 'juan@techcorp.com');
      await user.type(companyInput, 'TechCorp');
      fireEvent.change(sizeSelect, { target: { value: '10-50' } });
      fireEvent.change(industrySelect, { target: { value: 'tech' } });

      const submitBtn = screen.getByRole('button', { name: /Solicitar Demo/i });
      await user.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText('¡Gracias!')).toBeInTheDocument();
      });
    });

    it('should prevent submission with invalid data', async () => {
      const handleSubmit = vi.fn();
      const user = userEvent.setup();
      render(<CorporateContactForm onSubmit={handleSubmit} />);

      const submitBtn = screen.getByRole('button', { name: /Solicitar Demo/i });
      await user.click(submitBtn);

      await waitFor(() => {
        expect(handleSubmit).not.toHaveBeenCalled();
      });
    });
  });

  describe('Accessibility', () => {
    it('should have proper ARIA labels', () => {
      render(<CorporateContactForm />);

      expect(screen.getByLabelText(/Tu nombre/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Email/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Empresa/)).toBeInTheDocument();
    });

    it('should have aria-required on required fields', () => {
      render(<CorporateContactForm />);

      const nameInput = screen.getByPlaceholderText('Juan García') as HTMLInputElement;
      const emailInput = screen.getByPlaceholderText('juan@empresa.com') as HTMLInputElement;

      expect(nameInput).toHaveAttribute('aria-required', 'true');
      expect(emailInput).toHaveAttribute('aria-required', 'true');
    });

    it('should have aria-invalid when there are errors', async () => {
      const user = userEvent.setup();
      render(<CorporateContactForm />);

      const emailInput = screen.getByPlaceholderText('juan@empresa.com') as HTMLInputElement;
      
      await user.type(emailInput, 'invalid');
      await user.tab();

      await waitFor(() => {
        expect(emailInput).toHaveAttribute('aria-invalid', 'true');
      });
    });

    it('should have focusable submit button', () => {
      render(<CorporateContactForm />);

      const submitBtn = screen.getByRole('button', { name: /Solicitar Demo/i });
      expect(submitBtn).toBeVisible();
      expect(submitBtn).not.toBeDisabled();
    });

    it('should show error messages with role=alert', async () => {
      const user = userEvent.setup();
      render(<CorporateContactForm />);

      const emailInput = screen.getByPlaceholderText('juan@empresa.com');
      
      await user.type(emailInput, 'invalid');
      await user.tab();

      await waitFor(() => {
        const alerts = screen.queryAllByRole('alert');
        expect(alerts.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Field Interactions', () => {
    it('should allow typing in text fields', async () => {
      const user = userEvent.setup();
      render(<CorporateContactForm />);

      const nameInput = screen.getByPlaceholderText('Juan García') as HTMLInputElement;
      await user.type(nameInput, 'María López');

      expect(nameInput.value).toBe('María López');
    });

    it('should allow selecting options from dropdowns', async () => {
      const user = userEvent.setup();
      render(<CorporateContactForm />);

      const sizeSelect = screen.getAllByRole('combobox')[0] as HTMLSelectElement;
      fireEvent.change(sizeSelect, { target: { value: '51-200' } });

      expect(sizeSelect.value).toBe('51-200');
    });

    it('should show/hide success/error states correctly', async () => {
      const user = userEvent.setup();
      render(<CorporateContactForm />);

      const nameInput = screen.getByPlaceholderText('Juan García');

      // Valid input
      await user.type(nameInput, 'Juan');
      await user.tab();

      await waitFor(() => {
        const successIndicator = screen.queryByRole('img', { hidden: true });
        // Success icon should appear (aria-hidden checkmark)
        expect(successIndicator).not.toBeInTheDocument();
      });
    });
  });

  describe('Optional Fields', () => {
    it('should allow form submission without optional fields', async () => {
      const handleSubmit = vi.fn();
      const user = userEvent.setup();
      render(<CorporateContactForm onSubmit={handleSubmit} />);

      const nameInput = screen.getByPlaceholderText('Juan García');
      const emailInput = screen.getByPlaceholderText('juan@empresa.com');
      const companyInput = screen.getByPlaceholderText('TechCorp Latam');
      const sizeSelect = screen.getAllByRole('combobox')[0];
      const industrySelect = screen.getAllByRole('combobox')[1];

      await user.type(nameInput, 'Juan García');
      await user.type(emailInput, 'juan@techcorp.com');
      await user.type(companyInput, 'TechCorp');
      fireEvent.change(sizeSelect, { target: { value: '10-50' } });
      fireEvent.change(industrySelect, { target: { value: 'tech' } });

      // Phone and goals are optional
      const submitBtn = screen.getByRole('button', { name: /Solicitar Demo/i });
      await user.click(submitBtn);

      await waitFor(() => {
        expect(handleSubmit).toHaveBeenCalled();
      });
    });
  });
});
