import type { Meta, StoryObj } from '@storybook/react';
import { CarbonFootprintWidget } from '@/components/dashboard/widgets/CarbonFootprintWidget';

const meta: Meta<typeof CarbonFootprintWidget> = {
  title: 'Components/CarbonFootprintWidget',
  component: CarbonFootprintWidget,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CarbonFootprintWidget>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
