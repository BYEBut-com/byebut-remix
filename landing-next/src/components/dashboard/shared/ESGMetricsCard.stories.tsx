import type { Meta, StoryObj } from '@storybook/react';
import { ESGMetricsCard } from '@/components/dashboard/shared/ESGMetricsCard';

const meta: Meta<typeof ESGMetricsCard> = {
  title: 'Components/ESGMetricsCard',
  component: ESGMetricsCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ESGMetricsCard>;

export const Default: Story = {
  args: {
    data: undefined,
    title: undefined,
    showDownloadButton: undefined,
    onDownloadReport: undefined,
    className: undefined,
    compact: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
