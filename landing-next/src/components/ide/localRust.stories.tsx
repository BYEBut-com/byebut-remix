import type { Meta, StoryObj } from '@storybook/react';
import { ingestLocalRustEvidence } from '@/components/ide\localRust.ts';

const meta: Meta<typeof ingestLocalRustEvidence> = {
  title: 'Components/ingestLocalRustEvidence',
  component: ingestLocalRustEvidence,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ingestLocalRustEvidence>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
