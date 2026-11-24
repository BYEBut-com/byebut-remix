import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PricingReal } from '@/components/sections/PricingReal';

const meta: Meta<typeof PricingReal> = {
  title: 'Components/PricingReal',
  component: PricingReal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PricingReal>;

export const Default: Story = {
  args: {
    segment: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
