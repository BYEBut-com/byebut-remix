import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { editorTabs } from '@/components/ide/editorTabs';

const meta: Meta<typeof editorTabs> = {
  title: 'Components/reorderEditorTabs',
  component: editorTabs,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof editorTabs>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
