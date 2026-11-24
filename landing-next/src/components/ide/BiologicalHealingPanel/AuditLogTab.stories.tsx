import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AuditLogTab } from '@/components/ide/BiologicalHealingPanel/AuditLogTab';

const meta: Meta<typeof AuditLogTab> = {
  title: 'Components/AuditLogTab',
  component: AuditLogTab,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AuditLogTab>;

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
