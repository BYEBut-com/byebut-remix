import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { FacebookOauthButton } from '@/components/auth/facebook-oauth-button';

const meta: Meta<typeof FacebookOauthButton> = {
  title: 'Components/FacebookOAuthButton',
  component: FacebookOauthButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FacebookOauthButton>;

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
