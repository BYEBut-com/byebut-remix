import type { Meta, StoryObj } from '@storybook/react';
import { DataAnalyticsDashboard } from '@/components/dashboard/dashboard/DataAnalyticsDashboard';

const meta: Meta<typeof DataAnalyticsDashboard> = {
  title: 'Components/DataAnalyticsDashboard',
  component: DataAnalyticsDashboard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DataAnalyticsDashboard>;

export const Default: Story = {
  args: {
    organizationId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
