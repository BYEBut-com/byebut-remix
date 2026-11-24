import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { WheelPhysics } from '@/components/interactive/WheelPhysics';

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
