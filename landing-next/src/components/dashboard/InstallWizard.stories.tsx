import type { Meta, StoryObj } from '@storybook/react';
import { InstallWizard } from '@/components/dashboard\InstallWizard.tsx';

const meta: Meta<typeof InstallWizard> = {
  title: 'Components/InstallWizard',
  component: InstallWizard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof InstallWizard>;

export const Default: Story = {
  args: {
    isOpen: undefined,
    onClose: undefined,
    showConnectStep: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
