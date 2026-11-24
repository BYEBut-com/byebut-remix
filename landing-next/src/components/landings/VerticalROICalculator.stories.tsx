import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { VerticalROICalculator } from '@/components/landings/VerticalROICalculator';

const meta: Meta<typeof VerticalROICalculator> = {
  title: 'Components/VerticalROICalculator',
  component: VerticalROICalculator,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VerticalROICalculator>;

export const Default: Story = {
  args: {
    inputs: undefined,
    calculate: undefined,
    savings: undefined,
    unit: undefined,
    timeframe: undefined,
    co2Savings: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
