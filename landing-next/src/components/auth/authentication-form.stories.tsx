import type { Meta, StoryObj } from '@storybook/react';
import { AuthenticationForm } from '@/components/auth\authentication-form.tsx';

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
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
