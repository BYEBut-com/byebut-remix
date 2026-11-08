import type { Meta, StoryObj } from '@storybook/react';
import { DashboardCard } from '@/components/dashboard\DashboardCard.tsx';

const meta: Meta<typeof DashboardCard> = {
  title: 'Components/DashboardCard',
  component: DashboardCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DashboardCard>;

export const Default: Story = {
  args: {
    title: undefined,
    value: undefined,
    description: undefined,
    variant: undefined,
    icon: undefined,
    onClick: undefined,
    trend: undefined,
    trendValue: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
