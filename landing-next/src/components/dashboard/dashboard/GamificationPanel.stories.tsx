import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { GamificationPanel } from '@/components/dashboard/dashboard/GamificationPanel';

const meta: Meta<typeof GamificationPanel> = {
  title: 'Components/GamificationPanel',
  component: GamificationPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof GamificationPanel>;

export const Default: Story = {
  args: {
    deviceId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
