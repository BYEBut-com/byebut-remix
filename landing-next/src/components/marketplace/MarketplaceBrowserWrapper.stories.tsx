import type { Meta, StoryObj } from '@storybook/react';
import { MarketplaceBrowserWrapper } from '@/components/marketplace\MarketplaceBrowserWrapper.tsx';

const meta: Meta<typeof MarketplaceBrowserWrapper> = {
  title: 'Components/MarketplaceBrowserWrapper',
  component: MarketplaceBrowserWrapper,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof MarketplaceBrowserWrapper>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
