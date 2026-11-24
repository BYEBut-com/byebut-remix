import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { MotionBrush } from '@/components/ide/NeuralMediaStudioPanel/MotionBrush';

const meta: Meta<typeof MotionBrush> = {
  title: 'Components/MotionBrush',
  component: MotionBrush,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof MotionBrush>;

export const Default: Story = {
  args: {
    clip: undefined,
    track: undefined,
    initialRegions: undefined,
    sourceBase64: undefined,
    onApply: undefined,
    onClose: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
