import type { Meta, StoryObj } from '@storybook/react';
import { AutoDiscoveryPanel } from '@/components/ide\AutoDiscoveryPanel.tsx';

const meta: Meta<typeof AutoDiscoveryPanel> = {
  title: 'Components/AutoDiscoveryPanel',
  component: AutoDiscoveryPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AutoDiscoveryPanel>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
