import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';

const meta: Meta<typeof LoadingSkeleton> = {
  title: 'Components/LoadingSkeleton',
  component: LoadingSkeleton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof LoadingSkeleton>;

export const Default: Story = {
  args: {
    cardsCount: undefined,
    hasHero: undefined,
    hasCharts: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
