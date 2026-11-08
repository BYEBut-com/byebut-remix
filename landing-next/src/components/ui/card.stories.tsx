import type { Meta, StoryObj } from '@storybook/react';
import { Card } from '@/components/ui\card.tsx';

const meta: Meta<typeof Card> = {
  title: 'Components/card',
  component: card,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Card>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
