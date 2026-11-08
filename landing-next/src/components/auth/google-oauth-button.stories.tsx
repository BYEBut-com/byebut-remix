import type { Meta, StoryObj } from '@storybook/react';
import { GoogleOAuthButton } from '@/components/auth\google-oauth-button.tsx';

const meta: Meta<typeof GoogleOAuthButton> = {
  title: 'Components/GoogleOAuthButton',
  component: GoogleOAuthButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof GoogleOAuthButton>;

export const Default: Story = {
  args: {
    onSuccess: undefined,
    onError: undefined,
    mode: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
