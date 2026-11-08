import type { Meta, StoryObj } from '@storybook/react';
import { LoadingSkeleton } from '@/components/dashboard/LoadingSkeleton';

const meta: Meta<typeof LoadingSkeleton> = {
  title: 'Components/CardSkeleton',
  component: LoadingSkeleton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof LoadingSkeleton>;

export const Default: Story = {
  args: {
    count: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
