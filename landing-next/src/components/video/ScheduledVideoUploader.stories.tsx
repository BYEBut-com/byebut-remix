import type { Meta, StoryObj } from '@storybook/react';
import { ScheduledVideoUploader } from '@/components/video\ScheduledVideoUploader.tsx';

const meta: Meta<typeof ScheduledVideoUploader> = {
  title: 'Components/ScheduledVideoUploader',
  component: ScheduledVideoUploader,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ScheduledVideoUploader>;

export const Default: Story = {
  args: {
    onUpload: undefined,
    onSchedule: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
