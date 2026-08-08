import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import ToastNotification from './ToastNotification';

describe('ToastNotification', () => {
  it('renders success message correctly', () => {
    render(
      <ToastNotification 
        message="Success message" 
        type="success" 
        onClose={vi.fn()} 
      />
    );
    expect(screen.getByText('Success message')).toBeInTheDocument();
  });

  it('renders error message correctly', () => {
    render(
      <ToastNotification 
        message="Error message" 
        type="error" 
        onClose={vi.fn()} 
      />
    );
    expect(screen.getByText('Error message')).toBeInTheDocument();
  });

  it('shows check icon for success type', () => {
    const { container } = render(
      <ToastNotification 
        message="Success" 
        type="success" 
        onClose={vi.fn()} 
      />
    );
    expect(container.querySelector('[class*="text-brand-teal-500"]')).toBeInTheDocument();
  });

  it('shows alert icon for error type', () => {
    const { container } = render(
      <ToastNotification 
        message="Error" 
        type="error" 
        onClose={vi.fn()} 
      />
    );
    expect(container.querySelector('[class*="text-danger"]')).toBeInTheDocument();
  });
});