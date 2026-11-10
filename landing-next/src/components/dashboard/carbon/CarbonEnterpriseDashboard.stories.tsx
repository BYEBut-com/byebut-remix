import type { Meta, StoryObj } from '@storybook/react';
import { CarbonEnterpriseDashboard } from '@/components/dashboard/carbon/CarbonEnterpriseDashboard';

const meta: Meta<typeof CarbonEnterpriseDashboard> = {
  title: 'Components/CarbonEnterpriseDashboard',
  component: CarbonEnterpriseDashboard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CarbonEnterpriseDashboard>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
