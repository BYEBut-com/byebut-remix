import type { Meta, StoryObj } from '@storybook/react';
import { SovereignTimelineAndMotionBrush } from '@/components/video\SovereignTimelineAndMotionBrush.tsx';

const meta: Meta<typeof SovereignTimelineAndMotionBrush> = {
  title: 'Components/SovereignTimelineAndMotionBrush',
  component: SovereignTimelineAndMotionBrush,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SovereignTimelineAndMotionBrush>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
