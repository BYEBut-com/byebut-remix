import type { Meta, StoryObj } from '@storybook/react';
import { DialogHeader } from '@/components/ui\dialog.tsx';

const meta: Meta<typeof DialogHeader> = {
  title: 'Components/DialogHeader',
  component: DialogHeader,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DialogHeader>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
