import type { Meta, StoryObj } from '@storybook/react';
import { WalletConnectButton } from '@/components/web3\WalletConnectButton.tsx';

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
