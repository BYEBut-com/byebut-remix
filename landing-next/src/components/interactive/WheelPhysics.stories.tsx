import type { Meta, StoryObj } from '@storybook/react';
import { WheelPhysics } from '@/components/interactive\WheelPhysics.tsx';

const meta: Meta<typeof WheelPhysics> = {
  title: 'Components/WheelPhysics',
  component: WheelPhysics,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof WheelPhysics>;

export const Default: Story = {
  args: {
    children: undefined,
    damping: undefined,
    stiffness: undefined,
    mass: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
