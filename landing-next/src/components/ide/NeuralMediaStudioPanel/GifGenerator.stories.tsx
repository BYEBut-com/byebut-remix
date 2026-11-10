import type { Meta, StoryObj } from '@storybook/react';
import { GifGenerator } from '@/components/ide/NeuralMediaStudioPanel/GifGenerator';

const meta: Meta<typeof GifGenerator> = {
  title: 'Components/GifGenerator',
  component: GifGenerator,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof GifGenerator>;

export const Default: Story = {
  args: {
    onGifGenerated: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
