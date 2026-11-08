import type { Meta, StoryObj } from '@storybook/react';
import { AllDashboardSimplified } from '@/components/dashboard\AllDashboardSimplified.tsx';

const meta: Meta<typeof AllDashboardSimplified> = {
  title: 'Components/AllDashboardSimplified',
  component: AllDashboardSimplified,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AllDashboardSimplified>;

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
