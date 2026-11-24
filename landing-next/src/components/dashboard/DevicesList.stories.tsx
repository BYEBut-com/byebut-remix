import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DevicesList } from '@/components/dashboard/DevicesList';

const meta: Meta<typeof DevicesList> = {
  title: 'Components/DevicesListClient',
  component: DevicesList,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DevicesList>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
