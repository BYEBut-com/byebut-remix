import type { Meta, StoryObj } from '@storybook/react';
import { VoiceAgentInterface } from '@/components/agent\VoiceAgentInterface.tsx';

const meta: Meta<typeof VoiceAgentInterface> = {
  title: 'Components/VoiceAgentInterface',
  component: VoiceAgentInterface,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VoiceAgentInterface>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
