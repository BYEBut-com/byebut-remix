import type { Meta, StoryObj } from '@storybook/react';
import { FloatingAgentPanel } from '@/components/ide/FloatingPanel/components/FloatingAgentPanel';

const meta: Meta<typeof FloatingAgentPanel> = {
  title: 'Components/FloatingAgentPanel',
  component: FloatingAgentPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FloatingAgentPanel>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
