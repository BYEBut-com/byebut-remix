import type { Meta, StoryObj } from '@storybook/react';
import { PredictionsPanel } from '@/components/ide/PredictionsPanel';

const meta: Meta<typeof PredictionsPanel> = {
  title: 'Components/getColor',
  component: PredictionsPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PredictionsPanel>;

export const Default: Story = {
  args: {
    compact: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
