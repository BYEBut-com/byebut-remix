import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AnalyticsReports } from '@/components/dashboard/dashboard/AnalyticsReports';

const meta: Meta<typeof AnalyticsReports> = {
  title: 'Components/AnalyticsReports',
  component: AnalyticsReports,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AnalyticsReports>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
