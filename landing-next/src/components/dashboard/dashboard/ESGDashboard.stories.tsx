import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ESGDashboard } from '@/components/dashboard/dashboard/ESGDashboard';

const meta: Meta<typeof ESGDashboard> = {
  title: 'Components/ESGDashboard',
  component: ESGDashboard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ESGDashboard>;

export const Default: Story = {
  args: {
    organizationId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
