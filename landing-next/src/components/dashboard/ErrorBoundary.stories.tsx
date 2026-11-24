import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ErrorBoundary } from '@/components/dashboard/ErrorBoundary';

const meta: Meta<typeof ErrorBoundary> = {
  title: 'Components/ErrorBoundary',
  component: ErrorBoundary,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ErrorBoundary>;

export const Default: Story = {
  args: {
    children: undefined,
    fallback: undefined,
    onError: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
