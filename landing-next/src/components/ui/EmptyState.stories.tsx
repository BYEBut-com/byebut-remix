import type { Meta, StoryObj } from '@storybook/react';
import { EmptyDevicesState } from '@/components/ui\EmptyState.tsx';

const meta: Meta<typeof EmptyDevicesState> = {
  title: 'Components/EmptyDevicesState',
  component: EmptyDevicesState,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof EmptyDevicesState>;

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
