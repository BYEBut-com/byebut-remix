import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { input } from '@/components/ui/input';

const meta: Meta<typeof input> = {
  title: 'Components/input',
  component: input,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof input>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
