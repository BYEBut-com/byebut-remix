import type { Meta, StoryObj } from '@storybook/react';
import { DeviceManager } from '@/components/dashboard/dashboard/DeviceManager';

const meta: Meta<typeof DeviceManager> = {
  title: 'Components/useDeviceManager',
  component: DeviceManager,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DeviceManager>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
