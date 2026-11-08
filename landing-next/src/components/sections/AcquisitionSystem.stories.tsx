import type { Meta, StoryObj } from '@storybook/react';
import { AcquisitionSystem } from '@/components/sections\AcquisitionSystem.tsx';

const meta: Meta<typeof AcquisitionSystem> = {
  title: 'Components/AcquisitionSystem',
  component: AcquisitionSystem,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AcquisitionSystem>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
