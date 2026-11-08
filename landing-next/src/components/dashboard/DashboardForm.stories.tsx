import type { Meta, StoryObj } from '@storybook/react';
import { DashboardForm } from '@/components/dashboard\DashboardForm.tsx';

const meta: Meta<typeof DashboardForm> = {
  title: 'Components/DashboardForm',
  component: DashboardForm,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DashboardForm>;

export const Default: Story = {
  args: {
    label: undefined,
    error: undefined,
    required: undefined,
    children: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
