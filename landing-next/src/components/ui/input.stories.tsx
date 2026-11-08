import type { Meta, StoryObj } from '@storybook/react';
import { Input } from '@/components/ui\input.tsx';

const meta: Meta<typeof Input> = {
  title: 'Components/input',
  component: input,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Input>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
