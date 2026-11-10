import type { Meta, StoryObj } from '@storybook/react';
import { EnergyMetricsCard } from '@/components/dashboard/shared/EnergyMetricsCard';

const meta: Meta<typeof EnergyMetricsCard> = {
  title: 'Components/EnergyMetricsCard',
  component: EnergyMetricsCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof EnergyMetricsCard>;

export const Default: Story = {
  args: {
    data: undefined,
    title: undefined,
    className: undefined,
    compact: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
