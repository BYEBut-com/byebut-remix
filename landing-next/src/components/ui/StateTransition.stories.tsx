import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { StateTransition } from '@/components/ui/StateTransition';

const meta: Meta<typeof StateTransition> = {
  title: 'Components/FadeIn',
  component: StateTransition,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof StateTransition>;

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
