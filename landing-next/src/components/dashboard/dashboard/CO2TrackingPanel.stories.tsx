import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CO2TrackingPanel } from '@/components/dashboard/dashboard/CO2TrackingPanel';

const meta: Meta<typeof CO2TrackingPanel> = {
  title: 'Components/CO2TrackingPanel',
  component: CO2TrackingPanel2TrackingPanel2TrackingPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CO2TrackingPanel>;

export const Default: Story = {
  args: {
    organizationId: undefined,
    userId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
