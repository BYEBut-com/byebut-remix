import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { BlogSearch } from '@/components/blog/BlogSearch';

const meta: Meta<typeof BlogSearch> = {
  title: 'Components/BlogSearch',
  component: BlogSearch,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof BlogSearch>;

export const Default: Story = {
  args: {
    posts: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
