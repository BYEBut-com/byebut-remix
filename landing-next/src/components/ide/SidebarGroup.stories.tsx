import type { Meta, StoryObj } from '@storybook/react';
import { ChevronDown } from '@/components/ide\SidebarGroup.tsx';

const meta: Meta<typeof ChevronDown> = {
  title: 'Components/ChevronDown',
  component: ChevronDown,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ChevronDown>;

export const Default: Story = {
  args: {
    title: undefined,
    icon: undefined,
    color: undefined,
    children: undefined,
    defaultExpanded: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
