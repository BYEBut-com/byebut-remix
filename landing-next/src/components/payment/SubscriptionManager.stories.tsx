import type { Meta, StoryObj } from '@storybook/react';
import { SubscriptionManager } from '@/components/payment\SubscriptionManager.tsx';

const meta: Meta<typeof SubscriptionManager> = {
  title: 'Components/SubscriptionManager',
  component: SubscriptionManager,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SubscriptionManager>;

export const Default: Story = {
  args: {
    isOpen: undefined,
    userEmail: undefined,
    currentPlan: undefined,
    onSubscriptionUpdated: undefined,
    onClose: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
