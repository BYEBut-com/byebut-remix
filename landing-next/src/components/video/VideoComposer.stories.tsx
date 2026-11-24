import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { VideoComposer } from '@/components/video/VideoComposer';

const meta: Meta<typeof VideoComposer> = {
  title: 'Components/VideoComposer',
  component: VideoComposer,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VideoComposer>;

export const Default: Story = {
  args: {
    onExport: undefined,
    onPreviewChange: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
