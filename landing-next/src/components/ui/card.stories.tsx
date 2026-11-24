import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { card } from '@/components/ui/card';

const meta: Meta<typeof card> = {
  title: 'Components/card',
  component: card,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof card>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
