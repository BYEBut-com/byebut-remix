import type { Meta, StoryObj } from '@storybook/react';
import { SidebarGroup } from '@/components/ide/SidebarGroup';

const meta: Meta<typeof SidebarGroup> = {
  title: 'Components/ChevronDown',
  component: SidebarGroup,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SidebarGroup>;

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
