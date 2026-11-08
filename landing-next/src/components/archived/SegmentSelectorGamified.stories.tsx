import type { Meta, StoryObj } from '@storybook/react';
import { SegmentSelectorGamified } from '@/components/archived\SegmentSelectorGamified.tsx';

const meta: Meta<typeof SegmentSelectorGamified> = {
  title: 'Components/SegmentSelectorGamified',
  component: SegmentSelectorGamified,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SegmentSelectorGamified>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
