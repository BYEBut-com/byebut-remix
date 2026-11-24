import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { TokensEarnedCard } from '@/components/ecosystem/TokensEarnedCard';

const meta: Meta<typeof TokensEarnedCard> = {
  title: 'Components/TokensEarnedCard',
  component: TokensEarnedCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof TokensEarnedCard>;

export const Default: Story = {
  args: {
    tokensEarned: undefined,
    revenueUsd: undefined,
    byePriceUsd: undefined,
    change: undefined,
    loading: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
