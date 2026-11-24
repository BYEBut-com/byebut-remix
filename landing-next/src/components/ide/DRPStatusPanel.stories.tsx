import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DRPStatusPanel } from '@/components/ide/DRPStatusPanel';

const meta: Meta<typeof DRPStatusPanel> = {
  title: 'Components/RefreshIcon',
  component: DRPStatusPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DRPStatusPanel>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
