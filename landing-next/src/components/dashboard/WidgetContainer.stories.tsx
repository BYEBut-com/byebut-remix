import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { WidgetContainer } from '@/components/dashboard/WidgetContainer';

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
