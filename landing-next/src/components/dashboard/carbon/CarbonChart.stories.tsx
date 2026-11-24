import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CarbonChart } from '@/components/dashboard/carbon/CarbonChart';

const meta: Meta<typeof CarbonChart> = {
  title: 'Components/CarbonChart',
  component: CarbonChart,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CarbonChart>;

export const Default: Story = {
  args: {
    stats: undefined,
    isLoading: undefined,
    period: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
