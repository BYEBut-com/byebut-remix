import type { Meta, StoryObj } from '@storybook/react';
import { DevicesListClient } from '@/components/dashboard\DevicesList.tsx';

const meta: Meta<typeof DevicesListClient> = {
  title: 'Components/DevicesListClient',
  component: DevicesListClient,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DevicesListClient>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
