import type { Meta, StoryObj } from '@storybook/react';
import { VerticalTrustBenefits } from '@/components/landings\VerticalTrustBenefits.tsx';

const meta: Meta<typeof VerticalTrustBenefits> = {
  title: 'Components/VerticalTrustBenefits',
  component: VerticalTrustBenefits,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VerticalTrustBenefits>;

export const Default: Story = {
  args: {
    benefits: undefined,
    title: undefined,
    subtitle: undefined,
    gradient: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
