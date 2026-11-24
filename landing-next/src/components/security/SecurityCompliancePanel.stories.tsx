import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SecurityCompliancePanel } from '@/components/security/SecurityCompliancePanel';

const meta: Meta<typeof SecurityCompliancePanel> = {
  title: 'Components/SecurityCompliancePanel',
  component: SecurityCompliancePanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SecurityCompliancePanel>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
