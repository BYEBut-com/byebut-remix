import type { Meta, StoryObj } from '@storybook/react';
import { ContextSelector } from '@/components/dashboard/dashboard/ContextSelector';

const meta: Meta<typeof ContextSelector> = {
  title: 'Components/ContextSelector',
  component: ContextSelector,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ContextSelector>;

export const Default: Story = {
  args: {
    isOpen: undefined,
    onClose: undefined,
    isFirstVisit: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
