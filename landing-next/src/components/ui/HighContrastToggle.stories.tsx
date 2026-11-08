import type { Meta, StoryObj } from '@storybook/react';
import { HighContrastToggle } from '@/components/ui\HighContrastToggle.tsx';

const meta: Meta<typeof HighContrastToggle> = {
  title: 'Components/HighContrastToggle',
  component: HighContrastToggle,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof HighContrastToggle>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
