import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AgentTasksPanel } from '@/components/agent/AgentTasksPanel';

const meta: Meta<typeof AgentTasksPanel> = {
  title: 'Components/AgentTasksPanel',
  component: AgentTasksPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AgentTasksPanel>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
