import type { Meta, StoryObj } from '@storybook/react';
import { DevicesSection } from '@/components/dashboard/dashboard/DevicesSection';

const meta: Meta<typeof DevicesSection> = {
  title: 'Components/DevicesSection',
  component: DevicesSection,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DevicesSection>;

export const Default: Story = {
  args: {
    devices: undefined,
    childDevices: undefined,
    childDevicesScreenTime: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
