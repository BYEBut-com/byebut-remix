import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { IDEDesignSystem } from '@/components/ide/IDEDesignSystem';

const meta: Meta<typeof IDEDesignSystem> = {
  title: 'Components/IDE_TOKENS',
  component: IDEDesignSystem_TOKENS,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof IDEDesignSystem>;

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
