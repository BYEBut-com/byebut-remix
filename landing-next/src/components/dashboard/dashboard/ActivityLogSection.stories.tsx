import type { Meta, StoryObj } from '@storybook/react';
import { ActivityLogSection } from '@/components/dashboard/dashboard/ActivityLogSection';

const meta: Meta<typeof ActivityLogSection> = {
  title: 'Components/ActivityLogSection',
  component: ActivityLogSection,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ActivityLogSection>;

export const Default: Story = {
  args: {
    latestDecision: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
