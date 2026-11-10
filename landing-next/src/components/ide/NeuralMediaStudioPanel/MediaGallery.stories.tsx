import type { Meta, StoryObj } from '@storybook/react';
import { MediaGallery } from '@/components/ide/NeuralMediaStudioPanel/MediaGallery';

const meta: Meta<typeof MediaGallery> = {
  title: 'Components/MediaGallery',
  component: MediaGallery,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof MediaGallery>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
