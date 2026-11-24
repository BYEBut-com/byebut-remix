import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { tabs } from '@/components/ui/tabs';

const meta: Meta<typeof tabs> = {
  title: 'Components/tabs',
  component: tabs,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof tabs>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
