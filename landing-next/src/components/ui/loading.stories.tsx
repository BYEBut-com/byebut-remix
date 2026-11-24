import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { loading } from '@/components/ui/loading';

const meta: Meta<typeof loading> = {
  title: 'Components/Loading',
  component: loading,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof loading>;

export const Default: Story = {
  args: {
    size: undefined,
    text: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
