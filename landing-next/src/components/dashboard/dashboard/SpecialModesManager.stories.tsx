import type { Meta, StoryObj } from '@storybook/react';
import { SpecialModesManager } from '@/components/dashboard/dashboard/SpecialModesManager';

const meta: Meta<typeof SpecialModesManager> = {
  title: 'Components/SpecialModesManager',
  component: SpecialModesManager,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SpecialModesManager>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
