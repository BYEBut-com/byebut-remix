import type { Meta, StoryObj } from '@storybook/react';
import { SimplifiedDashboard } from '@/components/dashboard\SimplifiedDashboard.tsx';

const meta: Meta<typeof SimplifiedDashboard> = {
  title: 'Components/SimplifiedDashboard',
  component: SimplifiedDashboard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SimplifiedDashboard>;

export const Default: Story = {
  args: {
    userName: undefined,
    tenantId: undefined,
    onAddChild: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
