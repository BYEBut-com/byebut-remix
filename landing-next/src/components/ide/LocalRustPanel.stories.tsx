import type { Meta, StoryObj } from '@storybook/react';
import { LocalRustPanel } from '@/components/ide\LocalRustPanel.tsx';

const meta: Meta<typeof LocalRustPanel> = {
  title: 'Components/LocalRustPanel',
  component: LocalRustPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof LocalRustPanel>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
