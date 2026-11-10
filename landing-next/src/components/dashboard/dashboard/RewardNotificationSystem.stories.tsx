import type { Meta, StoryObj } from '@storybook/react';
import { RewardNotificationSystem } from '@/components/dashboard/dashboard/RewardNotificationSystem';

const meta: Meta<typeof RewardNotificationSystem> = {
  title: 'Components/RewardNotificationSystem',
  component: RewardNotificationSystem,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof RewardNotificationSystem>;

export const Default: Story = {
  args: {
    userId: undefined,
    deviceId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
