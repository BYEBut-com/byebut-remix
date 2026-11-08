import type { Meta, StoryObj } from '@storybook/react';
import { Types } from '@/components/ide\types.ts';

const meta: Meta<typeof Types> = {
  title: 'Components/types',
  component: types,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Types>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
