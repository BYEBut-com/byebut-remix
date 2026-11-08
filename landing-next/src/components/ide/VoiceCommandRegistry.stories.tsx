import type { Meta, StoryObj } from '@storybook/react';
import { matchVoiceCommand } from '@/components/ide\VoiceCommandRegistry.tsx';

const meta: Meta<typeof matchVoiceCommand> = {
  title: 'Components/matchVoiceCommand',
  component: matchVoiceCommand,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof matchVoiceCommand>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
