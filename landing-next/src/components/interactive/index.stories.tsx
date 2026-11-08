import type { Meta, StoryObj } from '@storybook/react';
import { Index } from '@/components/interactive\index.ts';

const meta: Meta<typeof Index> = {
  title: 'Components/index',
  component: index,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Index>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
