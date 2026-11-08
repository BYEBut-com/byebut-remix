import type { Meta, StoryObj } from '@storybook/react';
import { IDE_TOKENS } from '@/components/ide\IDEDesignSystem.tsx';

const meta: Meta<typeof IDE_TOKENS> = {
  title: 'Components/IDE_TOKENS',
  component: IDE_TOKENS,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof IDE_TOKENS>;

export const Default: Story = {
  args: {
    tabs: undefined,
    activeTab: undefined,
    onTabChange: undefined,
    accentColor: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
