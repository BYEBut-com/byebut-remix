import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { QuantumSpeculativePanel } from '@/components/ide/QuantumSpeculativePanel';

const meta: Meta<typeof QuantumSpeculativePanel> = {
  title: 'Components/QuantumSpeculativePanel',
  component: QuantumSpeculativePanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof QuantumSpeculativePanel>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
