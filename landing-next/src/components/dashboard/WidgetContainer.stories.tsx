import type { Meta, StoryObj } from '@storybook/react';
import { WidgetContainer } from '@/components/dashboard\WidgetContainer.tsx';

const meta: Meta<typeof WidgetContainer> = {
  title: 'Components/WidgetContainer',
  component: WidgetContainer,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof WidgetContainer>;

export const Default: Story = {
  args: {
    id: undefined,
    title: undefined,
    children: undefined,
    onRemove: undefined,
    defaultMinimized: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
