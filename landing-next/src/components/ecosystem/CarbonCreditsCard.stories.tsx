import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CarbonCreditsCard } from '@/components/ecosystem/CarbonCreditsCard';

const meta: Meta<typeof CarbonCreditsCard> = {
  title: 'Components/CarbonCreditsCard',
  component: CarbonCreditsCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CarbonCreditsCard>;

export const Default: Story = {
  args: {
    carbonCredits: undefined,
    co2SavedKg: undefined,
    change: undefined,
    loading: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
