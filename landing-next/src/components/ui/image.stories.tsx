import type { Meta, StoryObj } from '@storybook/react';
import { OptimizedImage } from '@/components/ui\image.tsx';

const meta: Meta<typeof OptimizedImage> = {
  title: 'Components/OptimizedImage',
  component: OptimizedImage,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof OptimizedImage>;

export const Default: Story = {
  args: {
    src: undefined,
    alt: undefined,
    width: undefined,
    height: undefined,
    className: undefined,
    priority: undefined,
    fill: undefined,
    sizes: undefined,
    quality: undefined,
    placeholder: undefined,
    blurDataURL: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
