import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { RustSidecarErrorBoundary } from '@/components/error-boundaries/RustSidecarErrorBoundary';

const meta: Meta<typeof RustSidecarErrorBoundary> = {
  title: 'Components/RustSidecarErrorBoundary',
  component: RustSidecarErrorBoundary,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof RustSidecarErrorBoundary>;

export const Default: Story = {
  args: {
    children: undefined,
    fallback: undefined,
    onRetry: undefined,
    componentName: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
