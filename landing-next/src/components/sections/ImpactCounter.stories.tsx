import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ImpactCounter } from '@/components/sections/ImpactCounter';

const meta: Meta<typeof ImpactCounter> = {
  title: 'Components/elapsed',
  component: ImpactCounter,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ImpactCounter>;

export const Default: Story = {
  args: {
    metrics: undefined,
    isRealTime: undefined,
    connectionError: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
