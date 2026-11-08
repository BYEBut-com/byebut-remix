import type { Meta, StoryObj } from '@storybook/react';
import { HeroPremium } from '@/components/sections\HeroPremium.tsx';

const meta: Meta<typeof HeroPremium> = {
  title: 'Components/HeroPremium',
  component: HeroPremium,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof HeroPremium>;

export const Default: Story = {
  args: {
    segment: undefined,
    metrics: undefined,
    isRealTime: undefined,
    onSegmentSelect: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
