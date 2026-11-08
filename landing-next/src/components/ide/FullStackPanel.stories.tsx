import type { Meta, StoryObj } from '@storybook/react';
import { FullStackPanel } from '@/components/ide\FullStackPanel.tsx';

const meta: Meta<typeof FullStackPanel> = {
  title: 'Components/FullStackPanel',
  component: FullStackPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FullStackPanel>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
