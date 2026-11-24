import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Sustainability } from '@/components/sections/Sustainability';

const meta: Meta<typeof Sustainability> = {
  title: 'Components/Sustainability',
  component: Sustainability,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Sustainability>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
