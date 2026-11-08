import type { Meta, StoryObj } from '@storybook/react';
import { AutonomousAgentPanel } from '@/components/ide\AutonomousAgentPanel.tsx';

const meta: Meta<typeof AutonomousAgentPanel> = {
  title: 'Components/AutonomousAgentPanel',
  component: AutonomousAgentPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AutonomousAgentPanel>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
