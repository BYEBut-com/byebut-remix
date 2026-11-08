import type { Meta, StoryObj } from '@storybook/react';
import { IDE_TERMINAL_SCROLLBACK_LIMIT } from '@/components/ide\terminalSessions.ts';

const meta: Meta<typeof IDE_TERMINAL_SCROLLBACK_LIMIT> = {
  title: 'Components/IDE_TERMINAL_SCROLLBACK_LIMIT',
  component: IDE_TERMINAL_SCROLLBACK_LIMIT,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof IDE_TERMINAL_SCROLLBACK_LIMIT>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
