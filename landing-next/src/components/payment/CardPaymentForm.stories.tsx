import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CardPaymentForm } from '@/components/payment/CardPaymentForm';

const meta: Meta<typeof CardPaymentForm> = {
  title: 'Components/CardPaymentForm',
  component: CardPaymentForm,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CardPaymentForm>;

export const Default: Story = {
  args: {
    amount: undefined,
    currency: undefined,
    onTokenGenerated: undefined,
    onError: undefined,
    onSuccess: undefined,
    isLoading: undefined,
    payerEmail: undefined,
    billingCycle: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
