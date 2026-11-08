import type { Meta, StoryObj } from '@storybook/react';
import { DashboardMockup } from '@/components/ui\DashboardMockup.tsx';

const meta: Meta<typeof DashboardMockup> = {
  title: 'Components/DashboardMockup',
  component: DashboardMockup,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DashboardMockup>;

export const Default: Story = {
  args: {
    glow: undefined,
    variant: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
