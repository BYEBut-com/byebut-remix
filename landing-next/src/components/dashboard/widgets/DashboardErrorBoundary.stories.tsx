import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DashboardErrorBoundary } from '@/components/dashboard/widgets/DashboardErrorBoundary';

const meta: Meta<typeof DashboardErrorBoundary> = {
  title: 'Components/DashboardErrorBoundary',
  component: DashboardErrorBoundary,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DashboardErrorBoundary>;

export const Default: Story = {
  args: {
    children: undefined,
    fallbackTitle: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
