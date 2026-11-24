import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { badge } from '@/components/ui/badge';

const meta: Meta<typeof badge> = {
  title: 'Components/badge',
  component: badge,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof badge>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
