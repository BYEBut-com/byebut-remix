import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { select } from '@/components/ui/select';

const meta: Meta<typeof select> = {
  title: 'Components/select',
  component: select,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof select>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
