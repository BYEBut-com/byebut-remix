import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DeviceBreakdown } from '@/components/dashboard/carbon/DeviceBreakdown';

const meta: Meta<typeof DeviceBreakdown> = {
  title: 'Components/DeviceBreakdown',
  component: DeviceBreakdown,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DeviceBreakdown>;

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
