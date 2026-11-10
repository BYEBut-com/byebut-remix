import type { Meta, StoryObj } from '@storybook/react';
import { ResonanceVisualizer } from '@/components/ResonanceVisualizer';

const meta: Meta<typeof ResonanceVisualizer> = {
  title: 'Components/ResonanceVisualizer',
  component: ResonanceVisualizer,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ResonanceVisualizer>;

export const Default: Story = {
  args: {
    mode: undefined,
    frequency: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
