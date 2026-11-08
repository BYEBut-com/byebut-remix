import type { Meta, StoryObj } from '@storybook/react';
import { fuzzyMatchScore } from '@/components/ide\ideSearch.ts';

const meta: Meta<typeof fuzzyMatchScore> = {
  title: 'Components/fuzzyMatchScore',
  component: fuzzyMatchScore,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof fuzzyMatchScore>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
