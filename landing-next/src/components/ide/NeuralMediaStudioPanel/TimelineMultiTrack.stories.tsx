import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { TimelineMultiTrack } from '@/components/ide/NeuralMediaStudioPanel/TimelineMultiTrack';

const meta: Meta<typeof TimelineMultiTrack> = {
  title: 'Components/onMove',
  component: TimelineMultiTrack,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof TimelineMultiTrack>;

export const Default: Story = {
  args: {
    track: undefined,
    onToggleLock: undefined,
    onToggleVisible: undefined,
    onDelete: undefined,
    onAddClip: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
