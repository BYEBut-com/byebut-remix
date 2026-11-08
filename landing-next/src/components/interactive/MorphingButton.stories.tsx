import type { Meta, StoryObj } from '@storybook/react';
import { MorphingButton } from '@/components/interactive\MorphingButton.tsx';

const meta: Meta<typeof MorphingButton> = {
  title: 'Components/MorphingButton',
  component: MorphingButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof MorphingButton>;

export const Default: Story = {
  args: {
    label: undefined,
    menu: undefined,
    onAction: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
