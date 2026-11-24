import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ApprovalQueuePanel } from '@/components/swarm-intelligence/ApprovalQueuePanel';

const meta: Meta<typeof ApprovalQueuePanel> = {
  title: 'Components/ApprovalQueuePanel',
  component: ApprovalQueuePanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ApprovalQueuePanel>;

export const Default: Story = {
  args: {
    pendingApprovals: undefined,
    loading: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
