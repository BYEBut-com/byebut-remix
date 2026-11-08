import type { Meta, StoryObj } from '@storybook/react';
import { WorkflowExecution } from '@/components/ide\WorkflowExecution.tsx';

const meta: Meta<typeof WorkflowExecution> = {
  title: 'Components/WorkflowExecution',
  component: WorkflowExecution,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof WorkflowExecution>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
