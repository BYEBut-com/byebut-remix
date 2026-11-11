import type { Meta, StoryObj } from '@storybook/react';
import { ErrorBoundary } from '@/components/error-boundary';

const meta: Meta<typeof ErrorBoundary> = {
  title: 'Components/error-boundary',
  component: ErrorBoundary - boundary,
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
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
