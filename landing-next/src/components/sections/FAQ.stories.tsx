import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { FAQ } from '@/components/sections/FAQ';

const meta: Meta<typeof FAQ> = {
  title: 'Components/FAQ',
  component: FAQ,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FAQ>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
