import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ErrorAlert } from '@/components/dashboard/ErrorAlert';

const meta: Meta<typeof ErrorAlert> = {
  title: 'Components/ErrorAlert',
  component: ErrorAlert,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ErrorAlert>;

export const Default: Story = {
  args: {
    title: undefined,
    message: undefined,
    onRetry: undefined,
    onDismiss: undefined,
    severity: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
