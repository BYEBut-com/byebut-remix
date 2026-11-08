import type { Meta, StoryObj } from '@storybook/react';
import { InvoiceGenerator } from '@/components/payment\InvoiceGenerator.tsx';

const meta: Meta<typeof InvoiceGenerator> = {
  title: 'Components/InvoiceGenerator',
  component: InvoiceGenerator,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof InvoiceGenerator>;

export const Default: Story = {
  args: {
    userId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
