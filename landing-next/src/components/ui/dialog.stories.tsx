import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { dialog } from '@/components/ui/dialog';

const meta: Meta<typeof dialog> = {
  title: 'Components/DialogHeader',
  component: dialog,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof dialog>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
