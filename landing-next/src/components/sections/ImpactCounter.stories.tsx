import type { Meta, StoryObj } from '@storybook/react';
import { Elapsed } from '@/components/sections\ImpactCounter.tsx';

const meta: Meta<typeof Elapsed> = {
  title: 'Components/elapsed',
  component: elapsed,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Elapsed>;

export const Default: Story = {
  args: {
    metrics: undefined,
    isRealTime: undefined,
    connectionError: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
