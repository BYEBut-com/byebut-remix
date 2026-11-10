import type { Meta, StoryObj } from '@storybook/react';
import { FloatingPanelManager } from '@/components/ide/FloatingPanel/FloatingPanelManager';

const meta: Meta<typeof FloatingPanelManager> = {
  title: 'Components/FloatingPanelManager',
  component: FloatingPanelManager,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FloatingPanelManager>;

export const Default: Story = {
  args: {
    children: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
