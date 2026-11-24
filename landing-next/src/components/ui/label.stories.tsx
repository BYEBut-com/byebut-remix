import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { label } from '@/components/ui/label';

const meta: Meta<typeof label> = {
  title: 'Components/label',
  component: label,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof label>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
