import type { Meta, StoryObj } from '@storybook/react';
import { Label } from '@/components/ui\label.tsx';

const meta: Meta<typeof Label> = {
  title: 'Components/label',
  component: label,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Label>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
