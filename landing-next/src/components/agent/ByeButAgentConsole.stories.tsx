import type { Meta, StoryObj } from '@storybook/react';
import { injectPremiumStyles } from '@/components/agent\ByeButAgentConsole.tsx';

const meta: Meta<typeof injectPremiumStyles> = {
  title: 'Components/injectPremiumStyles',
  component: injectPremiumStyles,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof injectPremiumStyles>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
