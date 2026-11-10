import type { Meta, StoryObj } from '@storybook/react';
import { ConnectivityManager } from '@/components/dashboard/dashboard/ConnectivityManager';

const meta: Meta<typeof ConnectivityManager> = {
  title: 'Components/useConnectivityManager',
  component: ConnectivityManager,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ConnectivityManager>;

export const Default: Story = {
  args: {
    tenantId: undefined,
    notificationPreferences: undefined,
    emailAlerts: undefined,
    connectivityAlerts: undefined,
    curfewAlerts: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
