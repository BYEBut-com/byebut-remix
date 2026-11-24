import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PredictionPanel } from '@/components/ide/BiologicalHealingPanel/PredictionPanel';

const meta: Meta<typeof PredictionPanel> = {
  title: 'Components/PredictionPanel',
  component: PredictionPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PredictionPanel>;

export const Default: Story = {
  args: {
    deviceId: undefined,
    enabled: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
