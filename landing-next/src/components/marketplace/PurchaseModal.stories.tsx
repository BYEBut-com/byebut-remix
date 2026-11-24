import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PurchaseModal } from '@/components/marketplace/PurchaseModal';

const meta: Meta<typeof PurchaseModal> = {
  title: 'Components/PurchaseModal',
  component: PurchaseModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PurchaseModal>;

export const Default: Story = {
  args: {
    nft: undefined,
    balance: undefined,
    onConfirm: undefined,
    onClose: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
