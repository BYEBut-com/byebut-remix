import type { Meta, StoryObj } from '@storybook/react';
import { DownloadSecurityReport } from '@/components/security\DownloadSecurityReport.tsx';

const meta: Meta<typeof DownloadSecurityReport> = {
  title: 'Components/DownloadSecurityReport',
  component: DownloadSecurityReport,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DownloadSecurityReport>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
