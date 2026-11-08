import type { Meta, StoryObj } from '@storybook/react';
import { Progress } from '@/components/ui\progress.tsx';

const meta: Meta<typeof Progress> = {
  title: 'Components/progress',
  component: progress,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Progress>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
