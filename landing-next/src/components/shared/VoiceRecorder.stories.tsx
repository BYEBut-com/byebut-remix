import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { VoiceRecorder } from '@/components/shared/VoiceRecorder';

const meta: Meta<typeof VoiceRecorder> = {
  title: 'Components/VoiceRecorder',
  component: VoiceRecorder,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VoiceRecorder>;

export const Default: Story = {
  args: {
    onTranscribe: undefined,
    disabled: undefined,
    language: undefined,
    maxDuration: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
