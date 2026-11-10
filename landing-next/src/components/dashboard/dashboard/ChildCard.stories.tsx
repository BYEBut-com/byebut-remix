import type { Meta, StoryObj } from '@storybook/react';
import { ChildCard } from '@/components/dashboard/dashboard/ChildCard';

const meta: Meta<typeof ChildCard> = {
  title: 'Components/ChildCard',
  component: ChildCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ChildCard>;

export const Default: Story = {
  args: {
    child: undefined,
    formatMinutes: undefined,
    formatTimeAgo: undefined,
    isPausing: undefined,
    onToggleStatus: undefined,
    isHovered: undefined,
    onHover: undefined,
    onLeave: undefined,
    swarmDecisionExplanation: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
