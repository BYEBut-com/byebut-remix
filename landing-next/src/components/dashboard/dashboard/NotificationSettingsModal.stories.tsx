import type { Meta, StoryObj } from '@storybook/react';
import { NotificationSettingsModal } from '@/components/dashboard/dashboard/NotificationSettingsModal';

const meta: Meta<typeof NotificationSettingsModal> = {
  title: 'Components/NotificationSettingsModal',
  component: NotificationSettingsModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof NotificationSettingsModal>;

export const Default: Story = {
  args: {
    isOpen: undefined,
    preferences: undefined,
    onPreferencesChange: undefined,
    onSave: undefined,
    onClose: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
