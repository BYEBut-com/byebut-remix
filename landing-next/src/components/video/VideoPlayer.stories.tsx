import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { VideoPlayer } from '@/components/video/VideoPlayer';

const meta: Meta<typeof VideoPlayer> = {
  title: 'Components/VideoPlayer',
  component: VideoPlayer,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VideoPlayer>;

export const Default: Story = {
  args: {
    src: undefined,
    title: undefined,
    thumbnail: undefined,
    metadata: undefined,
    onTimeUpdate: undefined,
    onEnded: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
