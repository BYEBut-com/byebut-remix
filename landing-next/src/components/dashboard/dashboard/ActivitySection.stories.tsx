import type { Meta, StoryObj } from '@storybook/react';
import { ActivitySection } from '@/components/dashboard/dashboard/ActivitySection';

const meta: Meta<typeof ActivitySection> = {
  title: 'Components/ActivitySection',
  component: ActivitySection,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ActivitySection>;

export const Default: Story = {
  args: {
    latestDecision: undefined,
    loading: undefined,
    onRefresh: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
