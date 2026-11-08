import type { Meta, StoryObj } from '@storybook/react';
import { ImageGallery } from '@/components/video\ImageGallery.tsx';

const meta: Meta<typeof ImageGallery> = {
  title: 'Components/ImageGallery',
  component: ImageGallery,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ImageGallery>;

export const Default: Story = {
  args: {
    items: undefined,
    onSelect: undefined,
    onReorder: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
