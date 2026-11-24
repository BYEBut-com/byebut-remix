import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';

const meta: Meta<typeof MetricCard> = {
  title: 'Components/MetricCard',
  component: MetricCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof MetricCard>;

export const Default: Story = {
  args: {
    title: undefined,
    value: undefined,
    unit: undefined,
    icon: undefined,
    change: undefined,
    period: undefined,
    isPositiveGood: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
