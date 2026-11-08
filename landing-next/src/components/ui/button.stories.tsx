import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '@/components/ui\button.tsx';

const meta: Meta<typeof Button> = {
  title: 'Components/button',
  component: button,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Button>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
