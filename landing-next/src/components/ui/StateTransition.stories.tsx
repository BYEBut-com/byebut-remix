import type { Meta, StoryObj } from '@storybook/react';
import { FadeIn } from '@/components/ui\StateTransition.tsx';

const meta: Meta<typeof FadeIn> = {
  title: 'Components/FadeIn',
  component: FadeIn,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FadeIn>;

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
