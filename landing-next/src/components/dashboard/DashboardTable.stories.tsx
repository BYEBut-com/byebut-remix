import type { Meta, StoryObj } from '@storybook/react';
import { DashboardTable } from '@/components/dashboard\DashboardTable.tsx';

const meta: Meta<typeof DashboardTable> = {
  title: 'Components/DashboardTable',
  component: DashboardTable,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DashboardTable>;

export const Default: Story = {
  args: {
    headers: undefined,
    rows: undefined,
    className: undefined,
    striped: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
