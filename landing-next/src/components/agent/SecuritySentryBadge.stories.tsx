import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SecuritySentryBadge } from '@/components/agent/SecuritySentryBadge';

const meta: Meta<typeof SecuritySentryBadge> = {
  title: 'Components/SecuritySentryBadge',
  component: SecuritySentryBadge,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SecuritySentryBadge>;

export const Default: Story = {
  args: {
    onStatusChange: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
