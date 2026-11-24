import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PredictorMetricsCard } from '@/components/ecosystem/PredictorMetricsCard';

const meta: Meta<typeof PredictorMetricsCard> = {
  title: 'Components/PredictorMetricsCard',
  component: PredictorMetricsCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PredictorMetricsCard>;

export const Default: Story = {
  args: {
    metrics: undefined,
    anomalies: undefined,
    loading: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
