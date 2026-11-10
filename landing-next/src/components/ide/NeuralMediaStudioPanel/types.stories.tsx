import type { Meta, StoryObj } from '@storybook/react';
import { types } from '@/components/ide/NeuralMediaStudioPanel/types';

const meta: Meta<typeof types> = {
  title: 'Components/types',
  component: types,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof types>;

export const Default: Story = {
  args: {
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
