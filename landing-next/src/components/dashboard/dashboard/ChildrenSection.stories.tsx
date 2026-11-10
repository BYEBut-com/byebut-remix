import type { Meta, StoryObj } from '@storybook/react';
import { ChildrenSection } from '@/components/dashboard/dashboard/ChildrenSection';

const meta: Meta<typeof ChildrenSection> = {
  title: 'Components/ChildrenSection',
  component: ChildrenSection,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ChildrenSection>;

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
