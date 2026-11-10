import type { Meta, StoryObj } from '@storybook/react';
import { PermissionRequestSystem } from '@/components/dashboard/dashboard/PermissionRequestSystem';

const meta: Meta<typeof PermissionRequestSystem> = {
  title: 'Components/PermissionRequestSystem',
  component: PermissionRequestSystem,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PermissionRequestSystem>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
