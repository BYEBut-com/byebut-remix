import type { Meta, StoryObj } from '@storybook/react';
import { ConnectivityAlerts } from '@/components/dashboard/dashboard/ConnectivityAlerts';

const meta: Meta<typeof ConnectivityAlerts> = {
  title: 'Components/ConnectivityAlerts',
  component: ConnectivityAlerts,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ConnectivityAlerts>;

export const Default: Story = {
  args: {
    sidecarDown: undefined,
    sidecarDownTimestamp: undefined,
    connectivityAlerts: undefined,
    onDismissAlert: undefined,
    onRetrySwarm: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
