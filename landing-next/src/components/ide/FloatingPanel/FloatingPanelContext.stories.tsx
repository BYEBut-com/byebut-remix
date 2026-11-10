import type { Meta, StoryObj } from '@storybook/react';
import { FloatingPanelContext } from '@/components/ide/FloatingPanel/FloatingPanelContext';

const meta: Meta<typeof FloatingPanelContext> = {
  title: 'Components/getInitialState',
  component: FloatingPanelContext,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FloatingPanelContext>;

export const Default: Story = {
  args: {
    children: undefined,
    containerWidth: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
