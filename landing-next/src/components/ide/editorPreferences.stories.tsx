import type { Meta, StoryObj } from '@storybook/react';
import { IDE_EDITOR_PREFERENCES_KEY } from '@/components/ide\editorPreferences.ts';

const meta: Meta<typeof IDE_EDITOR_PREFERENCES_KEY> = {
  title: 'Components/IDE_EDITOR_PREFERENCES_KEY',
  component: IDE_EDITOR_PREFERENCES_KEY,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof IDE_EDITOR_PREFERENCES_KEY>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
