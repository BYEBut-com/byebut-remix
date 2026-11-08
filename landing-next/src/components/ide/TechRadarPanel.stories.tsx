import type { Meta, StoryObj } from '@storybook/react';
import { minutesAgo } from '@/components/ide\TechRadarPanel.tsx';

const meta: Meta<typeof minutesAgo> = {
  title: 'Components/minutesAgo',
  component: minutesAgo,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof minutesAgo>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
