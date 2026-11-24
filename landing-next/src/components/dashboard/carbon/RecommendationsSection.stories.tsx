import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { RecommendationsSection } from '@/components/dashboard/carbon/RecommendationsSection';

const meta: Meta<typeof RecommendationsSection> = {
  title: 'Components/RecommendationsSection',
  component: RecommendationsSection,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof RecommendationsSection>;

export const Default: Story = {
  args: {
    stats: undefined,
    isLoading: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
