import type { Meta, StoryObj } from '@storybook/react';
import { ExecutiveDashboard } from '@/components/dashboard\ExecutiveDashboard.tsx';

const meta: Meta<typeof ExecutiveDashboard> = {
  title: 'Components/ExecutiveDashboard',
  component: ExecutiveDashboard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ExecutiveDashboard>;

export const Default: Story = {
  args: {
    tenantId: undefined,
    children: undefined,
    childDevices: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
