import type { Meta, StoryObj } from '@storybook/react';
import { ActionsPopover } from '@/components/agent\ActionsPopover.tsx';

const meta: Meta<typeof ActionsPopover> = {
  title: 'Components/ActionsPopover',
  component: ActionsPopover,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ActionsPopover>;

export const Default: Story = {
  args: {
    isOpen: undefined,
    onClose: undefined,
    selectedCategory: undefined,
    onCategoryChange: undefined,
    onActionSelect: undefined,
    anchorRef: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
