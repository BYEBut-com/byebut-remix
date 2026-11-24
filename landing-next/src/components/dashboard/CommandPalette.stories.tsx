import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CommandPalette } from '@/components/dashboard/CommandPalette';

const meta: Meta<typeof CommandPalette> = {
  title: 'Components/useCommandRegistry',
  component: CommandPalette,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CommandPalette>;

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
