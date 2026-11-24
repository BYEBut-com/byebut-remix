import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { predictionLearning } from '@/components/ide/predictionLearning';

const meta: Meta<typeof predictionLearning> = {
  title: 'Components/parsePredictionLearningSnapshot',
  component: predictionLearning,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof predictionLearning>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
