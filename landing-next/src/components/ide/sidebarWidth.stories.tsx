import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { sidebarWidth } from '@/components/ide/sidebarWidth';

const meta: Meta<typeof sidebarWidth> = {
  title: 'Components/IDE_SIDEBAR_WIDTH',
  component: sidebarWidth_SIDEBAR_WIDTH,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof sidebarWidth>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
