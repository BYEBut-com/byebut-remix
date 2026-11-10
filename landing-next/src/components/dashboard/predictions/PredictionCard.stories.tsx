import type { Meta, StoryObj } from '@storybook/react';
import { PredictionCard } from '@/components/dashboard/predictions/PredictionCard';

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
    prediction: undefined,
    onExecute: undefined,
    onBatchAdd: undefined,
    isBatched: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
