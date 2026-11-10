import type { Meta, StoryObj } from '@storybook/react';
import { SwarmSection } from '@/components/dashboard/dashboard/SwarmSection';

const meta: Meta<typeof SwarmSection> = {
  title: 'Components/SwarmSection',
  component: SwarmSection,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SwarmSection>;

export const Default: Story = {
  args: {
    tenantId: undefined,
    sidecarDown: undefined,
    pendingCommands: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
