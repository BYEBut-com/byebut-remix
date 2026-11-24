import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { TerminalCommandPrediction } from '@/components/ide/TerminalCommandPrediction';

const meta: Meta<typeof TerminalCommandPrediction> = {
  title: 'Components/useTerminalCommandPrediction',
  component: TerminalCommandPrediction,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof TerminalCommandPrediction>;

export const Default: Story = {
  args: {
    suggestions: undefined,
    selectedIndex: undefined,
    isLoading: undefined,
    onSelect: undefined,
    onClose: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
