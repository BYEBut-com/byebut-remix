import type { Meta, StoryObj } from '@storybook/react';
import { InlineHints } from '@/components/ide\InlineHints.tsx';

const meta: Meta<typeof InlineHints> = {
  title: 'Components/InlineHints',
  component: InlineHints,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof InlineHints>;

export const Default: Story = {
  args: {
    hints: undefined,
    visible: undefined,
    onHintClick: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
