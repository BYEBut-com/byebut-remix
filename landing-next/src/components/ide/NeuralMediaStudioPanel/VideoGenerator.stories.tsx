import type { Meta, StoryObj } from '@storybook/react';
import { VideoGenerator } from '@/components/ide/NeuralMediaStudioPanel/VideoGenerator';

const meta: Meta<typeof VideoGenerator> = {
  title: 'Components/VideoGenerator',
  component: VideoGenerator,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VideoGenerator>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
