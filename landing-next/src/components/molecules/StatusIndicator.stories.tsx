import type { Meta, StoryObj } from '@storybook/react';
import { StatusIndicator } from '@/components/molecules\StatusIndicator.tsx';

const meta: Meta<typeof StatusIndicator> = {
  title: 'Components/StatusIndicator',
  component: StatusIndicator,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof StatusIndicator>;

export const Default: Story = {
  args: {
    status: undefined,
    label: undefined,
    details: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
