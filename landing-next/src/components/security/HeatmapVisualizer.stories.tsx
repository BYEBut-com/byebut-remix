import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { HeatmapVisualizer } from '@/components/security/HeatmapVisualizer';

const meta: Meta<typeof HeatmapVisualizer> = {
  title: 'Components/HeatmapVisualizer',
  component: HeatmapVisualizer,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof HeatmapVisualizer>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
