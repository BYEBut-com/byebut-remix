import type { Meta, StoryObj } from '@storybook/react';
import { LandingMetricsDashboard } from '@/components/dashboard\LandingMetricsDashboard.tsx';

const meta: Meta<typeof LandingMetricsDashboard> = {
  title: 'Components/LandingMetricsDashboard',
  component: LandingMetricsDashboard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof LandingMetricsDashboard>;

export const Default: Story = {
  args: {
    showInProduction: undefined,
    refreshInterval: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
