import type { Meta, StoryObj } from '@storybook/react';
import { AppGeneratorPanel } from '@/components/ide\AppGeneratorPanel.tsx';

const meta: Meta<typeof AppGeneratorPanel> = {
  title: 'Components/AppGeneratorPanel',
  component: AppGeneratorPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AppGeneratorPanel>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
