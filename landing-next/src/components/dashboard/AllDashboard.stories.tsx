import type { Meta, StoryObj } from '@storybook/react';
import { AllDashboard } from '@/components/dashboard\AllDashboard.tsx';

const meta: Meta<typeof AllDashboard> = {
  title: 'Components/AllDashboard',
  component: AllDashboard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AllDashboard>;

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
