import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { terminalSessions } from '@/components/ide/terminalSessions';

const meta: Meta<typeof terminalSessions> = {
  title: 'Components/IDE_TERMINAL_SCROLLBACK_LIMIT',
  component: terminalSessions_TERMINAL_SCROLLBACK_LIMIT,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof terminalSessions>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
