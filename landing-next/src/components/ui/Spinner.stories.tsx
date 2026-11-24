import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Spinner } from '@/components/ui/Spinner';

const meta: Meta<typeof Spinner> = {
  title: 'Components/Spinner',
  component: Spinner,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Spinner>;

export const Default: Story = {
  args: {
    size: undefined,
    className: undefined,
    label: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
