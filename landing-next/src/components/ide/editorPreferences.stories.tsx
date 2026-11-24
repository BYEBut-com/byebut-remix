import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { editorPreferences } from '@/components/ide/editorPreferences';

const meta: Meta<typeof editorPreferences> = {
  title: 'Components/IDE_EDITOR_PREFERENCES_KEY',
  component: editorPreferences_EDITOR_PREFERENCES_KEY,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof editorPreferences>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
