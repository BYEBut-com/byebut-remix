import type { Meta, StoryObj } from '@storybook/react';
import { ByeButLiveFeed } from '@/components/sections\ByeButLiveFeed.tsx';

const meta: Meta<typeof ByeButLiveFeed> = {
  title: 'Components/ByeButLiveFeed',
  component: ByeButLiveFeed,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ByeButLiveFeed>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
