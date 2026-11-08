import type { Meta, StoryObj } from '@storybook/react';
import { DataProductPricingCalculator } from '@/components/sections\DataProductPricingCalculator.tsx';

const meta: Meta<typeof DataProductPricingCalculator> = {
  title: 'Components/DataProductPricingCalculator',
  component: DataProductPricingCalculator,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DataProductPricingCalculator>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
