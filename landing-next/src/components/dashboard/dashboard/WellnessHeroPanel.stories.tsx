import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { WellnessHeroPanel } from '@/components/dashboard/dashboard/WellnessHeroPanel';

const meta: Meta<typeof WellnessHeroPanel> = {
  title: 'Components/radius',
  component: WellnessHeroPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof WellnessHeroPanel>;

export const Default: Story = {
  args: {
    userName: undefined,
    streakDays: undefined,
    weeklyProgress: undefined,
    totalPoints: undefined,
    completedToday: undefined,
    totalHabitsToday: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
