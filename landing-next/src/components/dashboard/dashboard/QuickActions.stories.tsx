import type { Meta, StoryObj } from '@storybook/react';
import { QuickActions } from '@/components/dashboard/dashboard/QuickActions';

const meta: Meta<typeof QuickActions> = {
  title: 'Components/QuickActions',
  component: QuickActions,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof QuickActions>;

export const Default: Story = {
  args: {
    onAddChild: undefined,
    onLinkDevice: undefined,
    onRefresh: undefined,
    onPauseAll: undefined,
    onAddExtraTime: undefined,
    onSwarmReports: undefined,
    demoLoading: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
