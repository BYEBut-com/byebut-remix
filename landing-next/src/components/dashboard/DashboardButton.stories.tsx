import type { Meta, StoryObj } from '@storybook/react';
import { DashboardButton } from '@/components/dashboard\DashboardButton.tsx';

const meta: Meta<typeof DashboardButton> = {
  title: 'Components/DashboardButton',
  component: DashboardButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DashboardButton>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
