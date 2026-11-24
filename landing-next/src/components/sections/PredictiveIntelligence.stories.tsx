import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PredictiveIntelligence } from '@/components/sections/PredictiveIntelligence';

const meta: Meta<typeof PredictiveIntelligence> = {
  title: 'Components/PredictiveIntelligence',
  component: PredictiveIntelligence,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PredictiveIntelligence>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
