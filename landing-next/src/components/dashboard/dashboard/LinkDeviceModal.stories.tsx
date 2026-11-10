import type { Meta, StoryObj } from '@storybook/react';
import { LinkDeviceModal } from '@/components/dashboard/dashboard/LinkDeviceModal';

const meta: Meta<typeof LinkDeviceModal> = {
  title: 'Components/LinkDeviceModal',
  component: LinkDeviceModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof LinkDeviceModal>;

export const Default: Story = {
  args: {
    isOpen: undefined,
    registrationCode: undefined,
    onCodeChange: undefined,
    onLink: undefined,
    onClose: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
