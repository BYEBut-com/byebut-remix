import type { Meta, StoryObj } from '@storybook/react';
import { FamilyCalendarManager } from '@/components/dashboard/dashboard/FamilyCalendarManager';

const meta: Meta<typeof FamilyCalendarManager> = {
  title: 'Components/FamilyCalendarManager',
  component: FamilyCalendarManager,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FamilyCalendarManager>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
