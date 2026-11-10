import type { Meta, StoryObj } from '@storybook/react';
import { PanelContent } from '@/components/ide/FloatingPanel/components/PanelContent';

const meta: Meta<typeof PanelContent> = {
  title: 'Components/PanelContent',
  component: PanelContent,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PanelContent>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
