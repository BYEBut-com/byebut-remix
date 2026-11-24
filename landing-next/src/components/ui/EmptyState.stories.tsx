import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { EmptyState } from '@/components/ui/EmptyState';

const meta: Meta<typeof EmptyState> = {
  title: 'Components/EmptyDevicesState',
  component: EmptyState,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof EmptyState>;

export const Default: Story = {
  args: {
    onAddChild: undefined,
    onAddDevice: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
