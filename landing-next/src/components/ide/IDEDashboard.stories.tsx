import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { IDEDashboard } from '@/components/ide/IDEDashboard';

const meta: Meta<typeof IDEDashboard> = {
  title: 'Components/PanelLoadingFallback',
  component: IDEDashboard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof IDEDashboard>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
