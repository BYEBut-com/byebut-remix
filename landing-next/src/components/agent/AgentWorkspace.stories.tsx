import type { Meta, StoryObj } from '@storybook/react';
import { AgentWorkspace } from '@/components/agent\AgentWorkspace.tsx';

const meta: Meta<typeof AgentWorkspace> = {
  title: 'Components/AgentWorkspace',
  component: AgentWorkspace,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AgentWorkspace>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
