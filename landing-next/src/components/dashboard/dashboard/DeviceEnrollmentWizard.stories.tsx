import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DeviceEnrollmentWizard } from '@/components/dashboard/dashboard/DeviceEnrollmentWizard';

const meta: Meta<typeof DeviceEnrollmentWizard> = {
  title: 'Components/DeviceEnrollmentWizard',
  component: DeviceEnrollmentWizard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DeviceEnrollmentWizard>;

export const Default: Story = {
  args: {
    parentId: undefined,
    onComplete: undefined,
    onCancel: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
