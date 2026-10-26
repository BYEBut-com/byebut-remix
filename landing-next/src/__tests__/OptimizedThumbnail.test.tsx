import { render, screen } from '@testing-library/react';
import { OptimizedThumbnail } from '@/components/video/OptimizedThumbnail';
import { describe, it, expect, vi } from 'vitest';

describe('OptimizedThumbnail', () => {
  it('renders image with correct alt text', () => {
    render(
      <OptimizedThumbnail
        src="https://example.com/image.jpg"
        alt="Test image"
        width={400}
        height={300}
      />
    );

    const image = screen.getByAltText('Test image');
    expect(image).toBeInTheDocument();
  });

  it('applies custom className', () => {
    render(
      <OptimizedThumbnail
        src="https://example.com/image.jpg"
        alt="Test image"
        width={400}
        height={300}
        className="custom-class"
      />
    );

    const container = screen.getByAltText('Test image').parentElement;
    expect(container).toHaveClass('custom-class');
  });

  it('calls onClick handler when clicked', () => {
    const onClick = vi.fn();

    render(
      <OptimizedThumbnail
        src="https://example.com/image.jpg"
        alt="Test image"
        width={400}
        height={300}
        onClick={onClick}
      />
    );

    const container = screen.getByAltText('Test image').parentElement;
    expect(container).toHaveClass('cursor-pointer');
    container?.click();

    expect(onClick).toHaveBeenCalled();
  });

  it('renders image element', () => {
    const { container } = render(
      <OptimizedThumbnail
        src="https://example.com/image.jpg"
        alt="Test image"
        width={400}
        height={300}
      />
    );

    const image = container.querySelector('img');
    expect(image).toBeInTheDocument();
  });

  it('has overflow-hidden for proper image containment', () => {
    const { container } = render(
      <OptimizedThumbnail
        src="https://example.com/image.jpg"
        alt="Test image"
        width={400}
        height={300}
      />
    );

    const wrapper = container.firstChild;
    expect(wrapper).toHaveClass('overflow-hidden');
  });
});
