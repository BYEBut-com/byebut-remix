import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { textarea } from '@/components/ui/textarea';

const meta: Meta<typeof textarea> = {
  title: 'Components/textarea',
  component: textarea,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof textarea>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
