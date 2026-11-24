import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PredictedRecommendations } from '@/components/blog/PredictedRecommendations';

const meta: Meta<typeof PredictedRecommendations> = {
  title: 'Components/PredictedRecommendations',
  component: PredictedRecommendations,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PredictedRecommendations>;

export const Default: Story = {
  args: {
    currentPost: undefined,
    allPosts: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
