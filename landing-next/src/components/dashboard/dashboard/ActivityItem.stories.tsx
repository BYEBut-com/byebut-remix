import type { Meta, StoryObj } from '@storybook/react';
import { ActivityItem } from '@/components/dashboard/dashboard/ActivityItem';

const meta: Meta<typeof ActivityItem> = {
  title: 'Components/ActivityItem',
  component: ActivityItem,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ActivityItem>;

export const Default: Story = {
  args: {
    activity: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
