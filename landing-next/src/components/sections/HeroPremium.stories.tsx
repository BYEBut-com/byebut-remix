import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { HeroPremium } from '@/components/sections/HeroPremium';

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
