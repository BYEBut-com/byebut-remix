import type { Meta, StoryObj } from '@storybook/react';
import { Comparison } from '@/components/archived\Comparison.tsx';

const meta: Meta<typeof Comparison> = {
  title: 'Components/Comparison',
  component: Comparison,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Comparison>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
