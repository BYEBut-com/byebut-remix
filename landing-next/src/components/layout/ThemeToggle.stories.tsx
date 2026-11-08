import type { Meta, StoryObj } from '@storybook/react';
import { ThemeToggle } from '@/components\layout\ThemeToggle.tsx';

const meta: Meta<typeof ThemeToggle> = {
  title: 'Components/ThemeToggle',
  component: ThemeToggle,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ThemeToggle>;

export const Default: Story = {
  args: {
    className: undefined,
    showLabel: undefined,
    size: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
