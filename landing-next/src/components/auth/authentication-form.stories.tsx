import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AuthenticationForm } from '@/components/auth/authentication-form';

const meta: Meta<typeof AuthenticationForm> = {
  title: 'Components/AuthenticationForm',
  component: AuthenticationForm,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AuthenticationForm>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
