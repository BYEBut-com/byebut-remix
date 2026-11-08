import type { Meta, StoryObj } from '@storybook/react';
import { Badge } from '@/components/ui\badge.tsx';

const meta: Meta<typeof Badge> = {
  title: 'Components/badge',
  component: badge,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Badge>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
