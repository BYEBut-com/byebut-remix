import type { Meta, StoryObj } from '@storybook/react';
import { ChildDeviceCard } from '@/components/dashboard/dashboard/ChildDeviceCard';

const meta: Meta<typeof ChildDeviceCard> = {
  title: 'Components/ChildDeviceCard',
  component: ChildDeviceCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ChildDeviceCard>;

export const Default: Story = {
  args: {
    device: undefined,
    onPause: undefined,
    onResume: undefined,
    onForceReactivation: undefined,
    screenTimeData: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
