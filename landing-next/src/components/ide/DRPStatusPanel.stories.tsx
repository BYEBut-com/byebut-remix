import type { Meta, StoryObj } from '@storybook/react';
import { RefreshIcon } from '@/components/ide\DRPStatusPanel.tsx';

const meta: Meta<typeof RefreshIcon> = {
  title: 'Components/RefreshIcon',
  component: RefreshIcon,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof RefreshIcon>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
