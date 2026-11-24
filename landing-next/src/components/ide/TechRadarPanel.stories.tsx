import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { TechRadarPanel } from '@/components/ide/TechRadarPanel';

const meta: Meta<typeof TechRadarPanel> = {
  title: 'Components/minutesAgo',
  component: TechRadarPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof TechRadarPanel>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
