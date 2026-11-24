import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { workflowAnalytics } from '@/components/ide/workflowAnalytics';

const meta: Meta<typeof workflowAnalytics> = {
  title: 'Components/WORKFLOW_HISTORY_STORAGE_KEY',
  component: workflowAnalytics_HISTORY_STORAGE_KEY,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof workflowAnalytics>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
