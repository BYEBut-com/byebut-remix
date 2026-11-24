import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { animations } from '@/components/ui/animations';

const meta: Meta<typeof animations> = {
  title: 'Components/FadeIn',
  component: animations,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof animations>;

export const Default: Story = {
  args: {
    children: undefined,
    delay: undefined,
    duration: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
