import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { FluidCard } from '@/components/interactive/FluidCard';

const meta: Meta<typeof FluidCard> = {
  title: 'Components/FluidCard',
  component: FluidCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FluidCard>;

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
