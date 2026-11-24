import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AuthModal } from '@/components/auth/auth-modal';

const meta: Meta<typeof AuthModal> = {
  title: 'Components/AuthModal',
  component: AuthModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AuthModal>;

export const Default: Story = {
  args: {
    isOpen: undefined,
    onClose: undefined,
    defaultMode: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
