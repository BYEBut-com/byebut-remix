import type { Meta, StoryObj } from '@storybook/react';
import { MultiversePanel } from '@/components/ide\MultiversePanel.tsx';

const meta: Meta<typeof MultiversePanel> = {
  title: 'Components/MultiversePanel',
  component: MultiversePanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof MultiversePanel>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
