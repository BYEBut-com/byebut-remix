import type { Meta, StoryObj } from '@storybook/react';
import { MetricsDashboard } from '@/components/ide\MetricsDashboard.tsx';

const meta: Meta<typeof MetricsDashboard> = {
  title: 'Components/MetricsDashboard',
  component: MetricsDashboard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof MetricsDashboard>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
