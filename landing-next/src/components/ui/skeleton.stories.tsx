import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { skeleton } from '@/components/ui/skeleton';

const meta: Meta<typeof skeleton> = {
  title: 'Components/Skeleton',
  component: skeleton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof skeleton>;

export const Default: Story = {
  args: {
    className: undefined,
    width: undefined,
    height: undefined,
    circle: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
