import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { MorphingButton } from '@/components/interactive/MorphingButton';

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
