import type { Meta, StoryObj } from '@storybook/react';
import { StorageModeSelector } from '@/components/dashboard/dashboard/StorageModeSelector';

const meta: Meta<typeof StorageModeSelector> = {
  title: 'Components/StorageModeSelector',
  component: StorageModeSelector,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof StorageModeSelector>;

export const Default: Story = {
  args: {
    userId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
