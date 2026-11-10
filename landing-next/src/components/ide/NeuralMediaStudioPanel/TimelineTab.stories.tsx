import type { Meta, StoryObj } from '@storybook/react';
import { TimelineTab } from '@/components/ide/NeuralMediaStudioPanel/TimelineTab';

const meta: Meta<typeof TimelineTab> = {
  title: 'Components/TimelineTab',
  component: TimelineTab,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof TimelineTab>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
