import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { TableOfContents } from '@/components/blog/TableOfContents';

const meta: Meta<typeof TableOfContents> = {
  title: 'Components/TableOfContents',
  component: TableOfContents,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof TableOfContents>;

export const Default: Story = {
  args: {
    sections: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
