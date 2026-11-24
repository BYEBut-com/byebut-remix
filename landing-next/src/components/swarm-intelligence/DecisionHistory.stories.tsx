import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DecisionHistory } from '@/components/swarm-intelligence/DecisionHistory';

const meta: Meta<typeof DecisionHistory> = {
  title: 'Components/DecisionHistory',
  component: DecisionHistory,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DecisionHistory>;

export const Default: Story = {
  args: {
    agentMetrics: undefined,
    loading: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
