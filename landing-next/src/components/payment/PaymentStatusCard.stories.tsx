import type { Meta, StoryObj } from '@storybook/react';
import { PaymentStatusCard } from '@/components/payment\PaymentStatusCard.tsx';

const meta: Meta<typeof PaymentStatusCard> = {
  title: 'Components/PaymentStatusCard',
  component: PaymentStatusCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PaymentStatusCard>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
