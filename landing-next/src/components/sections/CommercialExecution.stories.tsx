import type { Meta, StoryObj } from '@storybook/react';
import { CommercialExecution } from '@/components/sections\CommercialExecution.tsx';

const meta: Meta<typeof CommercialExecution> = {
  title: 'Components/CommercialExecution',
  component: CommercialExecution,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CommercialExecution>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
