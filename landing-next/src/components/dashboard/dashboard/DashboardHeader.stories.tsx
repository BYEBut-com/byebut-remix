import type { Meta, StoryObj } from '@storybook/react';
import { DashboardHeader } from '@/components/dashboard/dashboard/DashboardHeader';

const meta: Meta<typeof DashboardHeader> = {
  title: 'Components/DashboardHeader',
  component: DashboardHeader,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DashboardHeader>;

export const Default: Story = {
  args: {
    userName: undefined,
    isRefreshing: undefined,
    enforcementLevel: undefined,
    onEnforcementLevelChange: undefined,
    onRefresh: undefined,
    onAddChild: undefined,
    onShowGDPRHub: undefined,
    onShowNotificationSettings: undefined,
    onShowNativeSetup: undefined,
    onShowSubscription: undefined,
    onOpenContextSelector: undefined,
    activePanel: undefined,
    onPanelChange: undefined,
    dashboardMode: undefined,
    onDashboardModeChange: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
