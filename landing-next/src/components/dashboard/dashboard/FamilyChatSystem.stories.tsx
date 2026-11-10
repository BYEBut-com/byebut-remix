import type { Meta, StoryObj } from '@storybook/react';
import { FamilyChatSystem } from '@/components/dashboard/dashboard/FamilyChatSystem';

const meta: Meta<typeof FamilyChatSystem> = {
  title: 'Components/FamilyChatSystem',
  component: FamilyChatSystem,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FamilyChatSystem>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
