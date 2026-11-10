import type { Meta, StoryObj } from '@storybook/react';
import { index } from '@/components/ide/BiologicalHealingPanel/index';

const meta: Meta<typeof index> = {
  title: 'Components/BiologicalHealingPanel',
  component: index,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof index>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
