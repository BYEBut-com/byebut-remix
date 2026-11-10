import type { Meta, StoryObj } from '@storybook/react';
import { ImageGenerator } from '@/components/ide/NeuralMediaStudioPanel/ImageGenerator';

const meta: Meta<typeof ImageGenerator> = {
  title: 'Components/ImageGenerator',
  component: ImageGenerator,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ImageGenerator>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
