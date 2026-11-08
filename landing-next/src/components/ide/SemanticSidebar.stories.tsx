import type { Meta, StoryObj } from '@storybook/react';
import { Folder } from '@/components/ide\SemanticSidebar.tsx';

const meta: Meta<typeof Folder> = {
  title: 'Components/Folder',
  component: Folder,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Folder>;

export const Default: Story = {
  args: {
    activePanel: undefined,
    onPanelSelect: undefined,
    collapsed: undefined,
    onOpenSettings: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
