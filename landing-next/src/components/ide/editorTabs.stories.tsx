import type { Meta, StoryObj } from '@storybook/react';
import { reorderEditorTabs } from '@/components/ide\editorTabs.ts';

const meta: Meta<typeof reorderEditorTabs> = {
  title: 'Components/reorderEditorTabs',
  component: reorderEditorTabs,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof reorderEditorTabs>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
