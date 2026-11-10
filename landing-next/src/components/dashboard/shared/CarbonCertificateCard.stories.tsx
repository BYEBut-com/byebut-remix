import type { Meta, StoryObj } from '@storybook/react';
import { CarbonCertificateCard } from '@/components/dashboard/shared/CarbonCertificateCard';

const meta: Meta<typeof CarbonCertificateCard> = {
  title: 'Components/CarbonCertificateCard',
  component: CarbonCertificateCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CarbonCertificateCard>;

export const Default: Story = {
  args: {
    data: undefined,
    title: undefined,
    showActions: undefined,
    onDownload: undefined,
    onShare: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
