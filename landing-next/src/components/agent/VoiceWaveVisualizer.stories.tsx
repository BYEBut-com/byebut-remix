import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { VoiceWaveVisualizer } from '@/components/agent/VoiceWaveVisualizer';

const meta: Meta<typeof VoiceWaveVisualizer> = {
  title: 'Components/VoiceWaveVisualizer',
  component: VoiceWaveVisualizer,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VoiceWaveVisualizer>;

export const Default: Story = {
  args: {
    isActive: undefined,
    color: undefined,
    bars: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
