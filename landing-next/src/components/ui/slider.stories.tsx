import type { Meta, StoryObj } from '@storybook/react';
import { Slider } from '@/components/ui\slider.tsx';

const meta: Meta<typeof Slider> = {
  title: 'Components/slider',
  component: slider,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Slider>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
