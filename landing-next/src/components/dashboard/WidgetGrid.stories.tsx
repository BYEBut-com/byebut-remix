import type { Meta, StoryObj } from '@storybook/react';
import { WidgetGrid } from '@/components/dashboard\WidgetGrid.tsx';

const meta: Meta<typeof WidgetGrid> = {
  title: 'Components/WidgetGrid',
  component: WidgetGrid,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof WidgetGrid>;

export const Default: Story = {
  args: {
    initialWidgets: undefined,
    onLayoutChange: undefined,
    accountId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
