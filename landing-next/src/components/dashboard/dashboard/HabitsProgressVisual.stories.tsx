import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { HabitsProgressVisual } from '@/components/dashboard/dashboard/HabitsProgressVisual';

const meta: Meta<typeof HabitsProgressVisual> = {
  title: 'Components/HabitsProgressVisual',
  component: HabitsProgressVisual,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof HabitsProgressVisual>;

export const Default: Story = {
  args: {
    habits: undefined,
    weeklyData: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
