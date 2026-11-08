import type { Meta, StoryObj } from '@storybook/react';
import { SegmentSelectorPremium } from '@/components/sections\SegmentSelectorPremium.tsx';

const meta: Meta<typeof SegmentSelectorPremium> = {
  title: 'Components/SegmentSelectorPremium',
  component: SegmentSelectorPremium,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SegmentSelectorPremium>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
