import type { Meta, StoryObj } from '@storybook/react';
import { InteractiveDemo } from '@/components/archived\InteractiveDemo.tsx';

const meta: Meta<typeof InteractiveDemo> = {
  title: 'Components/InteractiveDemo',
  component: InteractiveDemo,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof InteractiveDemo>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
