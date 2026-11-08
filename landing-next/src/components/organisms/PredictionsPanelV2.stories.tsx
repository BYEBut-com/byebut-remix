import type { Meta, StoryObj } from '@storybook/react';
import { PredictionsPanelV2 } from '@/components/organisms\PredictionsPanelV2.tsx';

const meta: Meta<typeof PredictionsPanelV2> = {
  title: 'Components/PredictionsPanelV2',
  component: PredictionsPanelV2,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PredictionsPanelV2>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
