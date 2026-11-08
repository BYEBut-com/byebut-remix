import type { Meta, StoryObj } from '@storybook/react';
import { DataMetric } from '@/components/molecules\DataMetric.tsx';

const meta: Meta<typeof DataMetric> = {
  title: 'Components/DataMetric',
  component: DataMetric,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DataMetric>;

export const Default: Story = {
  args: {
    label: undefined,
    value: undefined,
    unit: undefined,
    icon: undefined,
    trend: undefined,
    trendValue: undefined,
    loading: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
