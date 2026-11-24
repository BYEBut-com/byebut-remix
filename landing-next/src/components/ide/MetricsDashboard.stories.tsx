import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { MetricsDashboard } from '@/components/ide/MetricsDashboard';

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
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
