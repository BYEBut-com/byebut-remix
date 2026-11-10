import type { Meta, StoryObj } from '@storybook/react';
import { VerifiableCredentials } from '@/components/dashboard/carbon/VerifiableCredentials';

const meta: Meta<typeof VerifiableCredentials> = {
  title: 'Components/VerifiableCredentials',
  component: VerifiableCredentials,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VerifiableCredentials>;

export const Default: Story = {
  args: {
    userId: undefined,
    organizationId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
