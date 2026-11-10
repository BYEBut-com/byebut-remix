import type { Meta, StoryObj } from '@storybook/react';
import { PredictionList } from '@/components/dashboard/predictions/PredictionList';

const meta: Meta<typeof PredictionList> = {
  title: 'Components/PredictionList',
  component: PredictionList,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PredictionList>;

export const Default: Story = {
  args: {
    predictions: undefined,
    onExecute: undefined,
    onBatchAdd: undefined,
    batchedIds: undefined,
    selectedCategory: undefined,
    sortBy: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
