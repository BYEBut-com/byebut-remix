import type { Meta, StoryObj } from '@storybook/react';
import { Web3ConditionalProvider } from '@/components/web3/Web3ConditionalProvider';

const meta: Meta<typeof Web3ConditionalProvider> = {
  title: 'Components/Web3ConditionalProvider',
  component: Web3ConditionalProvider3ConditionalProvider3ConditionalProvider,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Web3ConditionalProvider>;

export const Default: Story = {
  args: {
    children: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
