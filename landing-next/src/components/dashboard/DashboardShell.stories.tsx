import type { Meta, StoryObj } from '@storybook/react';
import { DashboardShell } from '@/components/dashboard\DashboardShell.tsx';

const meta: Meta<typeof DashboardShell> = {
  title: 'Components/DashboardShell',
  component: DashboardShell,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DashboardShell>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
