import type { Meta, StoryObj } from '@storybook/react';
import { WORKFLOW_HISTORY_STORAGE_KEY } from '@/components/ide\workflowAnalytics.ts';

const meta: Meta<typeof WORKFLOW_HISTORY_STORAGE_KEY> = {
  title: 'Components/WORKFLOW_HISTORY_STORAGE_KEY',
  component: WORKFLOW_HISTORY_STORAGE_KEY,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof WORKFLOW_HISTORY_STORAGE_KEY>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
