import type { Meta, StoryObj } from '@storybook/react';
import { CardSkeleton } from '@/components/dashboard\LoadingSkeleton.tsx';

const meta: Meta<typeof CardSkeleton> = {
  title: 'Components/CardSkeleton',
  component: CardSkeleton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CardSkeleton>;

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
