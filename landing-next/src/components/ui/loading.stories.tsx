import type { Meta, StoryObj } from '@storybook/react';
import { Loading } from '@/components/ui\loading.tsx';

const meta: Meta<typeof Loading> = {
  title: 'Components/Loading',
  component: Loading,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Loading>;

export const Default: Story = {
  args: {
    size: undefined,
    text: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
