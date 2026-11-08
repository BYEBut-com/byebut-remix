import type { Meta, StoryObj } from '@storybook/react';
import { Textarea } from '@/components/ui\textarea.tsx';

const meta: Meta<typeof Textarea> = {
  title: 'Components/textarea',
  component: textarea,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Textarea>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
