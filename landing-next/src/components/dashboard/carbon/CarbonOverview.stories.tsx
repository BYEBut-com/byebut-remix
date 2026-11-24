import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CarbonOverview } from '@/components/dashboard/carbon/CarbonOverview';

const meta: Meta<typeof CarbonOverview> = {
  title: 'Components/animate',
  component: CarbonOverview,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CarbonOverview>;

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
