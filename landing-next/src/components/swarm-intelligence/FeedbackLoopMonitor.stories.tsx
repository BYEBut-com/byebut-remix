import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { FeedbackLoopMonitor } from '@/components/swarm-intelligence/FeedbackLoopMonitor';

const meta: Meta<typeof FeedbackLoopMonitor> = {
  title: 'Components/FeedbackLoopMonitor',
  component: FeedbackLoopMonitor,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FeedbackLoopMonitor>;

export const Default: Story = {
  args: {
    feedbackStats: undefined,
    coordinatorStats: undefined,
    loading: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
