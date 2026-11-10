import type { Meta, StoryObj } from '@storybook/react';
import { SwarmAIDashboard } from '@/components/dashboard/dashboard/SwarmAIDashboard';

const meta: Meta<typeof SwarmAIDashboard> = {
  title: 'Components/SwarmAIDashboard',
  component: SwarmAIDashboard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SwarmAIDashboard>;

export const Default: Story = {
  args: {
    tenantId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
