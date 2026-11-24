import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { localRust } from '@/components/ide/localRust';

const meta: Meta<typeof localRust> = {
  title: 'Components/ingestLocalRustEvidence',
  component: localRust,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof localRust>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
