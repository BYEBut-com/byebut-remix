import type { Meta, StoryObj } from '@storybook/react';
import { PanelLoadingFallback } from '@/components/ide\IDEDashboard.tsx';

const meta: Meta<typeof PanelLoadingFallback> = {
  title: 'Components/PanelLoadingFallback',
  component: PanelLoadingFallback,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PanelLoadingFallback>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
