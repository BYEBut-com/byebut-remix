import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ESGReportButton } from '@/components/esg/ESGReportButton';

const meta: Meta<typeof ESGReportButton> = {
  title: 'Components/ESGReportButton',
  component: ESGReportButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ESGReportButton>;

export const Default: Story = {
  args: {
    companyName: undefined,
    miners: undefined,
    totalCO2AvoidedKg: undefined,
    totalEnergySavedKWh: undefined,
    totalYieldEarnedUSD: undefined,
    className: undefined,
    period: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
