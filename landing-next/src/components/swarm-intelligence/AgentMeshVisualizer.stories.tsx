import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AgentMeshVisualizer } from '@/components/swarm-intelligence/AgentMeshVisualizer';

const meta: Meta<typeof AgentMeshVisualizer> = {
  title: 'Components/AgentMeshVisualizer',
  component: AgentMeshVisualizer,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AgentMeshVisualizer>;

export const Default: Story = {
  args: {
    meshStatus: undefined,
    loading: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
