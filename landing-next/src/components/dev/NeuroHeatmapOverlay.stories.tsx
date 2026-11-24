import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { NeuroHeatmapOverlay } from '@/components/dev/NeuroHeatmapOverlay';

const meta: Meta<typeof NeuroHeatmapOverlay> = {
  title: 'Components/NeuroHeatmapOverlay',
  component: NeuroHeatmapOverlay,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof NeuroHeatmapOverlay>;

export const Default: Story = {
  args: {
    insights: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
