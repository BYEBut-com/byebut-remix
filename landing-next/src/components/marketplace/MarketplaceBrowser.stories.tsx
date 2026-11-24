import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { MarketplaceBrowser } from '@/components/marketplace/MarketplaceBrowser';

const meta: Meta<typeof MarketplaceBrowser> = {
  title: 'Components/start',
  component: MarketplaceBrowser,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof MarketplaceBrowser>;

export const Default: Story = {
  args: {
    memberId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
