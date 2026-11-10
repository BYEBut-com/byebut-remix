import type { Meta, StoryObj } from '@storybook/react';
import { BatchTab } from '@/components/ide/NeuralMediaStudioPanel/BatchTab';

const meta: Meta<typeof BatchTab> = {
  title: 'Components/BatchTab',
  component: BatchTab,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof BatchTab>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
