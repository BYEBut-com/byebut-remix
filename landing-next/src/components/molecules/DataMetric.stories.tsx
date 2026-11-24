import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DataMetric } from '@/components/molecules/DataMetric';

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
