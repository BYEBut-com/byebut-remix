import type { Meta, StoryObj } from '@storybook/react';
import { Solution } from '@/components/sections\Solution.tsx';

const meta: Meta<typeof Solution> = {
  title: 'Components/Solution',
  component: Solution,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Solution>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
