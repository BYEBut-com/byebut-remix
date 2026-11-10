import type { Meta, StoryObj } from '@storybook/react';
import { ChildDevicesSection } from '@/components/dashboard/dashboard/ChildDevicesSection';

const meta: Meta<typeof ChildDevicesSection> = {
  title: 'Components/ChildDevicesSection',
  component: ChildDevicesSection,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ChildDevicesSection>;

export const Default: Story = {
  args: {
    childDevices: undefined,
    childDevicesScreenTime: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
