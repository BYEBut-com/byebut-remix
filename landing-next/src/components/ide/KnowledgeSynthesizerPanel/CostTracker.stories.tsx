import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CostTracker } from '@/components/ide/KnowledgeSynthesizerPanel/CostTracker';

const meta: Meta<typeof CostTracker> = {
  title: 'Components/CostTracker',
  component: CostTracker,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CostTracker>;

export const Default: Story = {
  args: {
    totalCost: undefined,
    totalSavings: undefined,
    compact: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
