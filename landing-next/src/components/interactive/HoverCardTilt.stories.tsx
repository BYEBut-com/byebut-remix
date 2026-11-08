import type { Meta, StoryObj } from '@storybook/react';
import { HoverCardTilt } from '@/components/interactive\HoverCardTilt.tsx';

const meta: Meta<typeof HoverCardTilt> = {
  title: 'Components/HoverCardTilt',
  component: HoverCardTilt,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof HoverCardTilt>;

export const Default: Story = {
  args: {
    children: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
