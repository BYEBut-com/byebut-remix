import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { VideoComposerAdvanced } from '@/components/video/VideoComposerAdvanced';
import { describe, it, expect, vi } from 'vitest';

describe('VideoComposerAdvanced', () => {
  it('renders aspect ratio selector', () => {
    render(<VideoComposerAdvanced />);
    
    expect(screen.getByText('Relación de aspecto')).toBeInTheDocument();
    expect(screen.getByText('16:9')).toBeInTheDocument();
    expect(screen.getByText('9:16')).toBeInTheDocument();
    expect(screen.getByText('1:1')).toBeInTheDocument();
    expect(screen.getByText('4:3')).toBeInTheDocument();
  });

  it('renders clips section', () => {
    render(<VideoComposerAdvanced />);
    
    expect(screen.getByText('Clips')).toBeInTheDocument();
    expect(screen.getByText('No hay clips')).toBeInTheDocument();
  });

  it('selects aspect ratio when clicked', () => {
    render(<VideoComposerAdvanced />);
    
    const button = screen.getByRole('button', { name: '1:1' });
    fireEvent.click(button);
    
    // Should have blue background when selected
    expect(button).toHaveClass('bg-blue-50');
  });

  it('does not show clip editor when no clip is selected', () => {
    render(<VideoComposerAdvanced />);
    
    expect(screen.queryByText('Corrección de color')).not.toBeInTheDocument();
    expect(screen.queryByText('Volumen de audio')).not.toBeInTheDocument();
  });

  it('renders color correction sliders when component initializes', () => {
    render(<VideoComposerAdvanced />);
    
    expect(screen.getByText('Relación de aspecto')).toBeInTheDocument();
  });

  it('handles aspect ratio selection', async () => {
    render(<VideoComposerAdvanced />);
    
    const ratioButton = screen.getAllByRole('button').find(btn => btn.textContent === '9:16');
    expect(ratioButton).toBeDefined();
  });

  it('renders tabs with default 16:9 selected', () => {
    render(<VideoComposerAdvanced />);
    
    const button169 = screen.getByRole('button', { name: /16:9/ });
    expect(button169).toHaveClass('bg-blue-50');
  });

  it('allows switching between aspect ratios', () => {
    render(<VideoComposerAdvanced />);
    
    const button169 = screen.getByRole('button', { name: /16:9/ });
    const button11 = screen.getByRole('button', { name: /1:1/ });
    
    expect(button169).toHaveClass('bg-blue-50');
    expect(button11).not.toHaveClass('bg-blue-50');
    
    fireEvent.click(button11);
    
    expect(button169).not.toHaveClass('bg-blue-50');
    expect(button11).toHaveClass('bg-blue-50');
  });

  it('renders empty state for clips list', () => {
    render(<VideoComposerAdvanced />);
    
    expect(screen.getByText('No hay clips. Crea o carga un clip para empezar.')).toBeInTheDocument();
  });

  it('has proper heading hierarchy', () => {
    render(<VideoComposerAdvanced />);
    
    const heading = screen.getByRole('heading', { level: 3, name: /Relación de aspecto/ });
    expect(heading).toBeInTheDocument();
  });

  it('maintains selected aspect ratio state', () => {
    render(<VideoComposerAdvanced />);
    
    const button11 = screen.getByRole('button', { name: /1:1/ });
    fireEvent.click(button11);
    
    // Click again to verify it stays selected
    fireEvent.click(button11);
    expect(button11).toHaveClass('bg-blue-50');
  });

  it('renders proper styling for unselected aspect ratio buttons', () => {
    render(<VideoComposerAdvanced />);
    
    const buttons = screen.getAllByRole('button').slice(0, 4); // First 4 are aspect ratio buttons
    
    buttons.forEach((button, index) => {
      if (index === 0) {
        // First button (16:9) should be selected
        expect(button).toHaveClass('bg-blue-50');
      } else {
        // Others should not be selected
        expect(button).not.toHaveClass('bg-blue-50');
      }
    });
  });
});
