import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PredictionsPanelV2 } from '@/components/organisms/PredictionsPanelV2';

const meta: Meta<typeof PredictionsPanelV2> = {
  title: 'Components/PredictionsPanelV2',
  component: PredictionsPanelV222,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PredictionsPanelV2>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
