import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { WalletConnectButton } from '@/components/web3/WalletConnectButton';

const meta: Meta<typeof WalletConnectButton> = {
  title: 'Components/WalletConnectButton',
  component: WalletConnectButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof WalletConnectButton>;

export const Default: Story = {
  args: {
    compact: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
