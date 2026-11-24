import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { VoiceCommandRegistry } from '@/components/ide/VoiceCommandRegistry';

const meta: Meta<typeof VoiceCommandRegistry> = {
  title: 'Components/matchVoiceCommand',
  component: VoiceCommandRegistry,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VoiceCommandRegistry>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
