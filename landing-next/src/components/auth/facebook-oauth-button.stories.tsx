import type { Meta, StoryObj } from '@storybook/react';
import { FacebookOAuthButton } from '@/components/auth\facebook-oauth-button.tsx';

const meta: Meta<typeof FacebookOAuthButton> = {
  title: 'Components/FacebookOAuthButton',
  component: FacebookOAuthButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FacebookOAuthButton>;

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
