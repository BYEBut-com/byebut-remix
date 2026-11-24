import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { OverviewModule } from '@/components/admin/OverviewModule';

const meta: Meta<typeof OverviewModule> = {
  title: 'Components/OverviewModule',
  component: OverviewModule,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof OverviewModule>;

export const Default: Story = {
  args: {
    title: undefined,
    value: undefined,
    change: undefined,
    trend: undefined,
    icon: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
