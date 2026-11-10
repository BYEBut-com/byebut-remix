import type { Meta, StoryObj } from '@storybook/react';
import { WellbeingMetricsCard } from '@/components/dashboard/shared/WellbeingMetricsCard';

const meta: Meta<typeof WellbeingMetricsCard> = {
  title: 'Components/WellbeingMetricsCard',
  component: WellbeingMetricsCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof WellbeingMetricsCard>;

export const Default: Story = {
  args: {
    data: undefined,
    title: undefined,
    metrics: undefined,
    label: undefined,
    value: undefined,
    unit: undefined,
    color: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
