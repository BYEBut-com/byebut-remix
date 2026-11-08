import type { Meta, StoryObj } from '@storybook/react';
import { ESGReportDocument } from '@/components/esg\ESGReportDocument.tsx';

const meta: Meta<typeof ESGReportDocument> = {
  title: 'Components/ESGReportDocument',
  component: ESGReportDocument,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ESGReportDocument>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
