import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { NftSummaryPanel } from '@/components/dashboard/dashboard/NftSummaryPanel';

const meta: Meta<typeof NftSummaryPanel> = {
  title: 'Components/NftSummaryPanel',
  component: NftSummaryPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof NftSummaryPanel>;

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
