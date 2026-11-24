import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { UnifiedMonitoringDashboard } from '@/components/dashboard/UnifiedMonitoringDashboard';

const meta: Meta<typeof UnifiedMonitoringDashboard> = {
  title: 'Components/UnifiedMonitoringDashboard',
  component: UnifiedMonitoringDashboard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof UnifiedMonitoringDashboard>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
