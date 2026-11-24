import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { VerticalPricingCards } from '@/components/landings/VerticalPricingCards';

const meta: Meta<typeof VerticalPricingCards> = {
  title: 'Components/VerticalPricingCards',
  component: VerticalPricingCards,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VerticalPricingCards>;

export const Default: Story = {
  args: {
    tiers: undefined,
    gradient: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
