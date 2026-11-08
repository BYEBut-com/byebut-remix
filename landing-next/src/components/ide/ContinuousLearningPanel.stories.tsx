import type { Meta, StoryObj } from '@storybook/react';
import { ContinuousLearningPanel } from '@/components/ide\ContinuousLearningPanel.tsx';

const meta: Meta<typeof ContinuousLearningPanel> = {
  title: 'Components/ContinuousLearningPanel',
  component: ContinuousLearningPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ContinuousLearningPanel>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
