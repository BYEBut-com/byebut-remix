import type { Meta, StoryObj } from '@storybook/react';
import { PredictionStats } from '@/components/dashboard/predictions/PredictionStats';

const meta: Meta<typeof PredictionStats> = {
  title: 'Components/PredictionStats',
  component: PredictionStats,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PredictionStats>;

export const Default: Story = {
  args: {
    predictions: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
