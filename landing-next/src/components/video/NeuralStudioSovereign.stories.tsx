import type { Meta, StoryObj } from '@storybook/react';
import { NeuralStudioSovereign } from '@/components/video\NeuralStudioSovereign.tsx';

const meta: Meta<typeof NeuralStudioSovereign> = {
  title: 'Components/NeuralStudioSovereign',
  component: NeuralStudioSovereign,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof NeuralStudioSovereign>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
