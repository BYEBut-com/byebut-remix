import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ChatBuildPanel } from '@/components/agent/ChatBuildPanel';

const meta: Meta<typeof ChatBuildPanel> = {
  title: 'Components/ChatBuildPanel',
  component: ChatBuildPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ChatBuildPanel>;

export const Default: Story = {
  args: {
    sessionId: undefined,
    userTier: undefined,
    onMessageSent: undefined,
    onSwitchToChat: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
