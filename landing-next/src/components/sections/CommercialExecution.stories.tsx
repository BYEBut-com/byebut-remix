import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CommercialExecution } from '@/components/sections/CommercialExecution';

const meta: Meta<typeof CommercialExecution> = {
  title: 'Components/CommercialExecution',
  component: CommercialExecution,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CommercialExecution>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
