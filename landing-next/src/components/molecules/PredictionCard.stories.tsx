import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PredictionCard } from '@/components/molecules/PredictionCard';

const meta: Meta<typeof PredictionCard> = {
  title: 'Components/PredictionCard',
  component: PredictionCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PredictionCard>;

export const Default: Story = {
  args: {
    engine: undefined,
    onRun: undefined,
    isRunning: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
