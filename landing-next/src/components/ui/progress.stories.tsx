import type { Meta, StoryObj } from '@storybook/react';
import { progress } from '@/components/ui/progress';

const meta: Meta<typeof progress> = {
  title: 'Components/progress',
  component: progress,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof progress>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
