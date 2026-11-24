import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { TrendingAnalysisPanel } from '@/components/ide/BiologicalHealingPanel/TrendingAnalysisPanel';

const meta: Meta<typeof TrendingAnalysisPanel> = {
  title: 'Components/TrendingAnalysisPanel',
  component: TrendingAnalysisPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof TrendingAnalysisPanel>;

export const Default: Story = {
  args: {
    deviceId: undefined,
    windowDays: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
