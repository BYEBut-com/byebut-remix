import type { Meta, StoryObj } from '@storybook/react';
import { RippleButton } from '@/components/ui\RippleButton.tsx';

const meta: Meta<typeof RippleButton> = {
  title: 'Components/RippleButton',
  component: RippleButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof RippleButton>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
