import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ActivityBreakdown } from '@/components/dashboard/carbon/ActivityBreakdown';

const meta: Meta<typeof ActivityBreakdown> = {
  title: 'Components/ActivityBreakdown',
  component: ActivityBreakdown,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ActivityBreakdown>;

export const Default: Story = {
  args: {
    stats: undefined,
    isLoading: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
