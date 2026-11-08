import type { Meta, StoryObj } from '@storybook/react';
import { AgentActionCard } from '@/components/agent\AgentActionCard.tsx';

const meta: Meta<typeof AgentActionCard> = {
  title: 'Components/AgentActionCard',
  component: AgentActionCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AgentActionCard>;

export const Default: Story = {
  args: {
    action: undefined,
    action_id: undefined,
    title: undefined,
    parameters: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
