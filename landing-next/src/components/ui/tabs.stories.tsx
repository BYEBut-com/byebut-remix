import type { Meta, StoryObj } from '@storybook/react';
import { Tabs } from '@/components/ui\tabs.tsx';

const meta: Meta<typeof Tabs> = {
  title: 'Components/tabs',
  component: tabs,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Tabs>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
