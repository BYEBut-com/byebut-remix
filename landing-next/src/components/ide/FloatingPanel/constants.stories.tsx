import type { Meta, StoryObj } from '@storybook/react';
import { constants } from '@/components/ide/FloatingPanel/constants';

const meta: Meta<typeof constants> = {
  title: 'Components/BREAKPOINTS',
  component: constants,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof constants>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
