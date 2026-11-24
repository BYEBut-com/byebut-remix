import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ByeButLiveFeed } from '@/components/sections/ByeButLiveFeed';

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
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
