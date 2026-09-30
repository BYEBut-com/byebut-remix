import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { VideoSearch } from '@/components/video/VideoSearch';
import { describe, it, expect, vi } from 'vitest';

describe('VideoSearch', () => {
  it('renders search input and filter button', () => {
    const onSearch = vi.fn();
    const onClear = vi.fn();
    
    render(<VideoSearch onSearch={onSearch} onClear={onClear} />);
    
    expect(screen.getByPlaceholderText(/Buscar videos/i)).toBeInTheDocument();
    expect(screen.getByText('Filtros')).toBeInTheDocument();
  });

  it('calls onSearch with debounce when query changes', async () => {
    const onSearch = vi.fn();
    const onClear = vi.fn();
    
    render(<VideoSearch onSearch={onSearch} onClear={onClear} />);
    
    const input = screen.getByPlaceholderText(/Buscar videos/i);
    fireEvent.change(input, { target: { value: 'test' } });
    
    // Should not be called immediately
    expect(onSearch).not.toHaveBeenCalled();
    
    // Should be called after debounce
    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledWith(
        expect.objectContaining({ query: 'test' })
      );
    }, { timeout: 1000 });
  });

  it('shows filter panel when filter button is clicked', () => {
    const onSearch = vi.fn();
    const onClear = vi.fn();
    
    render(<VideoSearch onSearch={onSearch} onClear={onClear} />);
    
    const filterButton = screen.getByText('Filtros');
    fireEvent.click(filterButton);
    
    expect(screen.getByText('Estado')).toBeInTheDocument();
    expect(screen.getByText('Desde')).toBeInTheDocument();
    expect(screen.getByText('Hasta')).toBeInTheDocument();
  });

  it('clears all filters when clear button is clicked', async () => {
    const onSearch = vi.fn();
    const onClear = vi.fn();
    
    render(<VideoSearch onSearch={onSearch} onClear={onClear} />);
    
    // Set a filter
    const input = screen.getByPlaceholderText(/Buscar videos/i);
    fireEvent.change(input, { target: { value: 'test' } });
    
    await waitFor(() => {
      expect(onSearch).toHaveBeenCalled();
    });

    // Open filter panel and click clear
    const filterButton = screen.getByText('Filtros');
    fireEvent.click(filterButton);
    
    const clearButton = screen.getByText('Limpiar filtros');
    fireEvent.click(clearButton);
    
    expect(onClear).toHaveBeenCalled();
    expect(input).toHaveValue('');
  });

  it('displays active filters as tags', async () => {
    const onSearch = vi.fn();
    const onClear = vi.fn();
    
    render(<VideoSearch onSearch={onSearch} onClear={onClear} />);
    
    const input = screen.getByPlaceholderText(/Buscar videos/i);
    fireEvent.change(input, { target: { value: 'beach' } });
    
    await waitFor(() => {
      expect(screen.getByText(/beach/i)).toBeInTheDocument();
    });
  });
});
