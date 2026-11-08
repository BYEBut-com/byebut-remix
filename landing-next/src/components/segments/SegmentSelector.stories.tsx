import type { Meta, StoryObj } from '@storybook/react';
import { SegmentSelector } from '@/components/segments\SegmentSelector.tsx';

const meta: Meta<typeof SegmentSelector> = {
  title: 'Components/SegmentSelector',
  component: SegmentSelector,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SegmentSelector>;

export const Default: Story = {
  args: {
    className: undefined,
    onSegmentChange: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
