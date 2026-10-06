import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import LinkDeviceModal from './LinkDeviceModal';

describe('LinkDeviceModal', () => {
  const mockProps = {
    isOpen: true,
    registrationCode: '',
    onCodeChange: vi.fn(),
    onLink: vi.fn(),
    onClose: vi.fn(),
  };

  it('renders when isOpen is true', () => {
    render(<LinkDeviceModal {...mockProps} />);
    expect(screen.getByText('Vincular dispositivo')).toBeInTheDocument();
  });

  it('does not render when isOpen is false', () => {
    render(<LinkDeviceModal {...mockProps} isOpen={false} />);
    expect(screen.queryByText('Vincular dispositivo')).not.toBeInTheDocument();
  });

  it('calls onClose when cancel button is clicked', () => {
    render(<LinkDeviceModal {...mockProps} />);
    const cancelButton = screen.getByText('Cancelar');
    fireEvent.click(cancelButton);
    expect(mockProps.onClose).toHaveBeenCalled();
  });

  it('calls onCodeChange when input changes', () => {
    render(<LinkDeviceModal {...mockProps} />);
    const input = screen.getByPlaceholderText('Ej: ABC123');
    fireEvent.change(input, { target: { value: 'ABC123' } });
    expect(mockProps.onCodeChange).toHaveBeenCalledWith('ABC123');
  });

  it('disables vincular button when code is not 6 characters', () => {
    render(<LinkDeviceModal {...mockProps} registrationCode="ABC" />);
    const linkButton = screen.getByText('Vincular');
    expect(linkButton).toBeDisabled();
  });

  it('enables vincular button when code is 6 characters', () => {
    render(<LinkDeviceModal {...mockProps} registrationCode="ABC123" />);
    const linkButton = screen.getByText('Vincular');
    expect(linkButton).not.toBeDisabled();
  });
});
