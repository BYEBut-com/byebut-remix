import type { Meta, StoryObj } from '@storybook/react';
import { DashboardMockup } from '@/components/ui\landing-components.tsx';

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
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
