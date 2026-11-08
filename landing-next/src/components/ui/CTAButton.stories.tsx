import type { Meta, StoryObj } from '@storybook/react';
import { CTAButton } from '@/components/ui\CTAButton.tsx';

const meta: Meta<typeof CTAButton> = {
  title: 'Components/CTAButton',
  component: CTAButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CTAButton>;

export const Default: Story = {
  args: {
    variant: undefined,
    size: undefined,
    href: undefined,
    onClick: undefined,
    disabled: undefined,
    children: undefined,
    className: undefined,
    isLoading: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
