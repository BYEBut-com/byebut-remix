import type { Meta, StoryObj } from '@storybook/react';
import { NativeSetupModal } from '@/components/dashboard/dashboard/NativeSetupModal';

const meta: Meta<typeof NativeSetupModal> = {
  title: 'Components/NativeSetupModal',
  component: NativeSetupModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof NativeSetupModal>;

export const Default: Story = {
  args: {
    isOpen: undefined,
    childDevices: undefined,
    nativeSetupStatus: undefined,
    onClose: undefined,
    onConfigureDevice: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
