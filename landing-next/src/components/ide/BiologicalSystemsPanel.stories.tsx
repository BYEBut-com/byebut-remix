import type { Meta, StoryObj } from '@storybook/react';
import { BiologicalSystemsPanel } from '@/components/ide\BiologicalSystemsPanel.tsx';

const meta: Meta<typeof BiologicalSystemsPanel> = {
  title: 'Components/BiologicalSystemsPanel',
  component: BiologicalSystemsPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof BiologicalSystemsPanel>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
