import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { RarityBreakdown } from '@/components/marketplace/RarityBreakdown';

const meta: Meta<typeof RarityBreakdown> = {
  title: 'Components/RarityBreakdown',
  component: RarityBreakdown,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof RarityBreakdown>;

export const Default: Story = {
  args: {
    breakdown: undefined,
    totalValueEcoPoints: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
