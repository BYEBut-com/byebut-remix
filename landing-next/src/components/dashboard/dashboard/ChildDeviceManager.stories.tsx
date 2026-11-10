import type { Meta, StoryObj } from '@storybook/react';
import { ChildDeviceManager } from '@/components/dashboard/dashboard/ChildDeviceManager';

const meta: Meta<typeof ChildDeviceManager> = {
  title: 'Components/useChildDeviceManager',
  component: ChildDeviceManager,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ChildDeviceManager>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
