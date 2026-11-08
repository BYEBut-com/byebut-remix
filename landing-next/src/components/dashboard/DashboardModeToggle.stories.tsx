import type { Meta, StoryObj } from '@storybook/react';
import { DashboardModeToggle } from '@/components/dashboard\DashboardModeToggle.tsx';

const meta: Meta<typeof DashboardModeToggle> = {
  title: 'Components/DashboardModeToggle',
  component: DashboardModeToggle,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DashboardModeToggle>;

export const Default: Story = {
  args: {
    mode: undefined,
    onModeChange: undefined,
    isLoading: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
