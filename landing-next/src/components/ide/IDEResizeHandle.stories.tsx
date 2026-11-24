import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { IDEResizeHandle } from '@/components/ide/IDEResizeHandle';

const meta: Meta<typeof IDEResizeHandle> = {
  title: 'Components/IDEResizeHandle',
  component: IDEResizeHandle,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof IDEResizeHandle>;

export const Default: Story = {
  args: {
    value: undefined,
    min: undefined,
    max: undefined,
    controls: undefined,
    label: undefined,
    onValueChange: undefined,
    onPointerDown: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
