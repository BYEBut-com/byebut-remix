import type { Meta, StoryObj } from '@storybook/react';
import { InnovationHubPanel } from '@/components/dashboard\InnovationHubPanel.tsx';

const meta: Meta<typeof InnovationHubPanel> = {
  title: 'Components/InnovationHubPanel',
  component: InnovationHubPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof InnovationHubPanel>;

export const Default: Story = {
  args: {
    compact: undefined,
    autoRun: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
