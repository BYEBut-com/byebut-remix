import type { Meta, StoryObj } from '@storybook/react';
import { DeviceStatusWidget } from '@/components/dashboard/widgets/DeviceStatusWidget';

const meta: Meta<typeof DeviceStatusWidget> = {
  title: 'Components/DeviceStatusWidget',
  component: DeviceStatusWidget,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DeviceStatusWidget>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
