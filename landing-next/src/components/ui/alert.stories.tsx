import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { alert } from '@/components/ui/alert';

const meta: Meta<typeof alert> = {
  title: 'Components/Alert',
  component: alert,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof alert>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
