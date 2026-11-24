import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { GoogleOauthButton } from '@/components/auth/google-oauth-button';

const meta: Meta<typeof GoogleOauthButton> = {
  title: 'Components/GoogleOAuthButton',
  component: GoogleOauthButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof GoogleOauthButton>;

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
