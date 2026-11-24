import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SlidingTabs } from '@/components/interactive/SlidingTabs';

const meta: Meta<typeof SlidingTabs> = {
  title: 'Components/SlidingTabs',
  component: SlidingTabs,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SlidingTabs>;

export const Default: Story = {
  args: {
    tabs: undefined,
    defaultTab: undefined,
    onTabChange: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
