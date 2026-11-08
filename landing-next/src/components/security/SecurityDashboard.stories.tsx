import type { Meta, StoryObj } from '@storybook/react';
import { SecurityDashboard } from '@/components/security\SecurityDashboard.tsx';

const meta: Meta<typeof SecurityDashboard> = {
  title: 'Components/SecurityDashboard',
  component: SecurityDashboard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SecurityDashboard>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
