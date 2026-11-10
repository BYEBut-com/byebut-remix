import type { Meta, StoryObj } from '@storybook/react';
import { ChildrenListSection } from '@/components/dashboard/dashboard/ChildrenListSection';

const meta: Meta<typeof ChildrenListSection> = {
  title: 'Components/ChildrenListSection',
  component: ChildrenListSection,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ChildrenListSection>;

export const Default: Story = {
  args: {
    children: undefined,
    loading: undefined,
    error: undefined,
    latestDecision: undefined,
    pausingDeviceId: undefined,
    hoveredCard: undefined,
    formatMinutes: undefined,
    formatTimeAgo: undefined,
    toggleChildStatus: undefined,
    setHoveredCard: undefined,
    onAddChild: undefined,
    onRetry: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
