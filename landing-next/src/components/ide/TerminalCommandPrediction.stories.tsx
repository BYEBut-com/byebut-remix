import type { Meta, StoryObj } from '@storybook/react';
import { useTerminalCommandPrediction } from '@/components/ide\TerminalCommandPrediction.tsx';

const meta: Meta<typeof useTerminalCommandPrediction> = {
  title: 'Components/useTerminalCommandPrediction',
  component: useTerminalCommandPrediction,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof useTerminalCommandPrediction>;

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
