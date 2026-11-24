import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { NFTCard } from '@/components/marketplace/NFTCard';

const meta: Meta<typeof NFTCard> = {
  title: 'Components/NFTCard',
  component: NFTCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof NFTCard>;

export const Default: Story = {
  args: {
    nft: undefined,
    action: undefined,
    onBuy: undefined,
    disabled: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
