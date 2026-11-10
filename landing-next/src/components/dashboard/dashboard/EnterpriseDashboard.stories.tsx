import type { Meta, StoryObj } from '@storybook/react';
import { EnterpriseDashboard } from '@/components/dashboard/dashboard/EnterpriseDashboard';

const meta: Meta<typeof EnterpriseDashboard> = {
  title: 'Components/EnterpriseDashboard',
  component: EnterpriseDashboard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof EnterpriseDashboard>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
