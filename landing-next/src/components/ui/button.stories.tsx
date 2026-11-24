import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { button } from '@/components/ui/button';

const meta: Meta<typeof button> = {
  title: 'Components/button',
  component: button,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof button>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
