import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SmartTvControlPanel } from '@/components/dashboard/dashboard/SmartTvControlPanel';

const meta: Meta<typeof SmartTvControlPanel> = {
  title: 'Components/SmartTvControlPanel',
  component: SmartTvControlPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SmartTvControlPanel>;

export const Default: Story = {
  args: {
    tenantId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
