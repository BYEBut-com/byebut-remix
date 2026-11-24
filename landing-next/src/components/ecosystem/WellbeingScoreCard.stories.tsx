import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { WellbeingScoreCard } from '@/components/ecosystem/WellbeingScoreCard';

const meta: Meta<typeof WellbeingScoreCard> = {
  title: 'Components/WellbeingScoreCard',
  component: WellbeingScoreCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof WellbeingScoreCard>;

export const Default: Story = {
  args: {
    score: undefined,
    achievements: undefined,
    change: undefined,
    loading: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
