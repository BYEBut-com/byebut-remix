import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { image } from '@/components/ui/image';

const meta: Meta<typeof image> = {
  title: 'Components/OptimizedImage',
  component: image,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof image>;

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
