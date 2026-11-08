import type { Meta, StoryObj } from '@storybook/react';
import { Problem } from '@/components/sections\Problem.tsx';

const meta: Meta<typeof Problem> = {
  title: 'Components/Problem',
  component: Problem,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Problem>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
