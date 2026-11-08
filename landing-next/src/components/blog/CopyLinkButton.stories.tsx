import type { Meta, StoryObj } from '@storybook/react';
import { CopyLinkButton } from '@/components/blog\CopyLinkButton.tsx';

const meta: Meta<typeof CopyLinkButton> = {
  title: 'Components/CopyLinkButton',
  component: CopyLinkButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CopyLinkButton>;

export const Default: Story = {
  args: {
    url: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
