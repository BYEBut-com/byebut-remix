import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ByeButAgentConsole } from '@/components/agent/ByeButAgentConsole';

const meta: Meta<typeof ByeButAgentConsole> = {
  title: 'Components/injectPremiumStyles',
  component: ByeButAgentConsole,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ByeButAgentConsole>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
