import type { Meta, StoryObj } from '@storybook/react';
import { DecisionHistory } from '@/components/swarm-intelligence\DecisionHistory.tsx';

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
