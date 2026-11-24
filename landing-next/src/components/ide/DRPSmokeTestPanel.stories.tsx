import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DRPSmokeTestPanel } from '@/components/ide/DRPSmokeTestPanel';

const meta: Meta<typeof DRPSmokeTestPanel> = {
  title: 'Components/PlayIcon',
  component: DRPSmokeTestPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DRPSmokeTestPanel>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
