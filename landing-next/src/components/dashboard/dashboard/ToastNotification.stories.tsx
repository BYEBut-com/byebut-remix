import type { Meta, StoryObj } from '@storybook/react';
import { ToastNotification } from '@/components/dashboard/dashboard/ToastNotification';

const meta: Meta<typeof ToastNotification> = {
  title: 'Components/ToastNotification',
  component: ToastNotification,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ToastNotification>;

export const Default: Story = {
  args: {
    message: undefined,
    type: undefined,
    onClose: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
