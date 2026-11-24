import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { StatusIndicator } from '@/components/dashboard/widgets/StatusIndicator';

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
    name: undefined,
    status: undefined,
    latencyMs: undefined,
    port: undefined,
    compact: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
