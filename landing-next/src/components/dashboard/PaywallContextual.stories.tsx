import type { Meta, StoryObj } from '@storybook/react';
import { PaywallContextual } from '@/components/dashboard\PaywallContextual.tsx';

const meta: Meta<typeof PaywallContextual> = {
  title: 'Components/PaywallContextual',
  component: PaywallContextual,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PaywallContextual>;

export const Default: Story = {
  args: {
    isOpen: undefined,
    onClose: undefined,
    trigger: undefined,
    userEmail: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
