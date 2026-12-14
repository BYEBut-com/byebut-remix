import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { HeroInnovation } from '@/components/sections/HeroInnovation';

const meta: Meta<typeof HeroInnovation> = {
  title: 'Components/HeroInnovation',
  component: HeroInnovation,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof HeroInnovation>;

export const Default: Story = {
  args: {
    segment: undefined,
    predictorSuggestion: undefined,
    predictorBasis: undefined,
    predictorLoading: undefined,
    predictorFallback: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
