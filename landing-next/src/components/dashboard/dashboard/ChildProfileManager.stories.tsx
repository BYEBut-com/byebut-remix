import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ChildProfileManager } from '@/components/dashboard/dashboard/ChildProfileManager';

const meta: Meta<typeof ChildProfileManager> = {
  title: 'Components/ChildProfileManager',
  component: ChildProfileManager,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ChildProfileManager>;

export const Default: Story = {
  args: {
    familyId: undefined,
    userId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
