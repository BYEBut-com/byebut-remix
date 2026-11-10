import type { Meta, StoryObj } from '@storybook/react';
import { PanelHeader } from '@/components/ide/FloatingPanel/components/PanelHeader';

const meta: Meta<typeof PanelHeader> = {
  title: 'Components/PanelHeader',
  component: PanelHeader,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PanelHeader>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
