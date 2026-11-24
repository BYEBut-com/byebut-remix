import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { GlobalUniversalCheckoutModal } from '@/components/payment/GlobalUniversalCheckoutModal';

const meta: Meta<typeof GlobalUniversalCheckoutModal> = {
  title: 'Components/GlobalUniversalCheckoutModal',
  component: GlobalUniversalCheckoutModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof GlobalUniversalCheckoutModal>;

export const Default: Story = {
  args: {
    isOpen: undefined,
    onClose: undefined,
    userEmail: undefined,
    defaultPlan: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
