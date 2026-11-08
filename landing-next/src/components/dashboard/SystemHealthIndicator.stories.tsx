import type { Meta, StoryObj } from '@storybook/react';
import { SystemHealthIndicator } from '@/components/dashboard\SystemHealthIndicator.tsx';

const meta: Meta<typeof SystemHealthIndicator> = {
  title: 'Components/SystemHealthIndicator',
  component: SystemHealthIndicator,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SystemHealthIndicator>;

export const Default: Story = {
  args: {
    status: undefined,
    lastCheck: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
