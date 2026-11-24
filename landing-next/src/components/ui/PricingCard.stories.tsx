import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PricingCard } from '@/components/ui/PricingCard';

const meta: Meta<typeof PricingCard> = {
  title: 'Components/PricingCard',
  component: PricingCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PricingCard>;

export const Default: Story = {
  args: {
    name: undefined,
    price: undefined,
    period: undefined,
    description: undefined,
    features: undefined,
    cta: undefined,
    ctaHref: undefined,
    highlighted: undefined,
    badge: undefined,
    variant: undefined,
    showPaymentMethods: undefined,
    gradientColor: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
