import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { StatusIndicator } from '@/components/molecules/StatusIndicator';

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
