import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SemanticSidebar } from '@/components/ide/SemanticSidebar';

const meta: Meta<typeof SemanticSidebar> = {
  title: 'Components/Folder',
  component: SemanticSidebar,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SemanticSidebar>;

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
