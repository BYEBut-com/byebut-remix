import type { Meta, StoryObj } from '@storybook/react';
import { Skeleton } from '@/components/ui\skeleton.tsx';

const meta: Meta<typeof Skeleton> = {
  title: 'Components/Skeleton',
  component: Skeleton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Skeleton>;

export const Default: Story = {
  args: {
    className: undefined,
    width: undefined,
    height: undefined,
    circle: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
