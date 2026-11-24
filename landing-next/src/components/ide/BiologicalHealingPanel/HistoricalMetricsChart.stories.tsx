import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { HistoricalMetricsChart } from '@/components/ide/BiologicalHealingPanel/HistoricalMetricsChart';

const meta: Meta<typeof HistoricalMetricsChart> = {
  title: 'Components/HistoricalMetricsChart',
  component: HistoricalMetricsChart,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof HistoricalMetricsChart>;

export const Default: Story = {
  args: {
    deviceId: undefined,
    windowDays: undefined,
    metrics: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
