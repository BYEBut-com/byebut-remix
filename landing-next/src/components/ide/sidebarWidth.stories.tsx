import type { Meta, StoryObj } from '@storybook/react';
import { IDE_SIDEBAR_WIDTH } from '@/components/ide\sidebarWidth.ts';

const meta: Meta<typeof IDE_SIDEBAR_WIDTH> = {
  title: 'Components/IDE_SIDEBAR_WIDTH',
  component: IDE_SIDEBAR_WIDTH,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof IDE_SIDEBAR_WIDTH>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
