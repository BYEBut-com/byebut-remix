import type { Meta, StoryObj } from '@storybook/react';
import { FloatingParticles } from '@/components/ui\FloatingParticles.tsx';

const meta: Meta<typeof FloatingParticles> = {
  title: 'Components/FloatingParticles',
  component: FloatingParticles,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FloatingParticles>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
