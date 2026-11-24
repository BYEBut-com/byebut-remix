import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { BiologicalSystemsPanel } from '@/components/ide/BiologicalSystemsPanel';

const meta: Meta<typeof BiologicalSystemsPanel> = {
  title: 'Components/BiologicalSystemsPanel',
  component: BiologicalSystemsPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof BiologicalSystemsPanel>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
