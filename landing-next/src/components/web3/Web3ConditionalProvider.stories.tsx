import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { WebConditionalProvider } from '@/components/web3/WebConditionalProvider';

const meta: Meta<typeof WebConditionalProvider> = {
  title: 'Components/WebConditionalProvider',
  component: Web3ConditionalProvider3ConditionalProviderConditionalProvider,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof WebConditionalProvider>;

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
