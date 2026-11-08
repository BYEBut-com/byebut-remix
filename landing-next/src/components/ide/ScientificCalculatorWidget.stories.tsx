import type { Meta, StoryObj } from '@storybook/react';
import { ScientificCalculatorWidget } from '@/components/ide\ScientificCalculatorWidget.tsx';

const meta: Meta<typeof ScientificCalculatorWidget> = {
  title: 'Components/ScientificCalculatorWidget',
  component: ScientificCalculatorWidget,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ScientificCalculatorWidget>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
