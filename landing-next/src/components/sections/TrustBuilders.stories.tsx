import type { Meta, StoryObj } from '@storybook/react';
import { TrustBuilders } from '@/components/sections\TrustBuilders.tsx';

const meta: Meta<typeof TrustBuilders> = {
  title: 'Components/TrustBuilders',
  component: TrustBuilders,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof TrustBuilders>;

export const Default: Story = {
  args: {
    segment: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
