import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { BlogListContainer } from '@/components/sections/BlogListContainer';

const meta: Meta<typeof BlogListContainer> = {
  title: 'Components/BlogListContainer',
  component: BlogListContainer,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof BlogListContainer>;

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
