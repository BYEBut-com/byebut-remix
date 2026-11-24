import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { WebAuthnAuth } from '@/components/auth/WebAuthnAuth';

const meta: Meta<typeof WebAuthnAuth> = {
  title: 'Components/WebAuthnAuth',
  component: WebAuthnAuth,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof WebAuthnAuth>;

export const Default: Story = {
  args: {
    mode: undefined,
    deviceName: undefined,
    onSuccess: undefined,
    onCancel: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
