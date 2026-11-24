import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { TierSelector } from '@/components/kyc/TierSelector';

const meta: Meta<typeof TierSelector> = {
  title: 'Components/TierSelector',
  component: TierSelector,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof TierSelector>;

export const Default: Story = {
  args: {
    currentTier: undefined,
    onSelect: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
