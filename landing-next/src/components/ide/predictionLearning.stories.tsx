import type { Meta, StoryObj } from '@storybook/react';
import { parsePredictionLearningSnapshot } from '@/components/ide\predictionLearning.ts';

const meta: Meta<typeof parsePredictionLearningSnapshot> = {
  title: 'Components/parsePredictionLearningSnapshot',
  component: parsePredictionLearningSnapshot,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof parsePredictionLearningSnapshot>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
