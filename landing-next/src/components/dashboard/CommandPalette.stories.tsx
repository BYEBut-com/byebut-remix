import type { Meta, StoryObj } from '@storybook/react';
import { useCommandRegistry } from '@/components/dashboard\CommandPalette.tsx';

const meta: Meta<typeof useCommandRegistry> = {
  title: 'Components/useCommandRegistry',
  component: useCommandRegistry,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof useCommandRegistry>;

export const Default: Story = {
  args: {
    isOpen: undefined,
    onClose: undefined,
    onRunEngine: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
