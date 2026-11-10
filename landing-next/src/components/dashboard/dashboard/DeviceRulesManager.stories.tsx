import type { Meta, StoryObj } from '@storybook/react';
import { DeviceRulesManager } from '@/components/dashboard/dashboard/DeviceRulesManager';

const meta: Meta<typeof DeviceRulesManager> = {
  title: 'Components/DeviceRulesManager',
  component: DeviceRulesManager,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DeviceRulesManager>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
