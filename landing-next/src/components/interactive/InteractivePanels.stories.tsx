import type { Meta, StoryObj } from '@storybook/react';
import { InteractivePanels } from '@/components/interactive\InteractivePanels.tsx';

const meta: Meta<typeof InteractivePanels> = {
  title: 'Components/InteractivePanels',
  component: InteractivePanels,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof InteractivePanels>;

export const Default: Story = {
  args: {
    items: undefined,
    onReorder: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
