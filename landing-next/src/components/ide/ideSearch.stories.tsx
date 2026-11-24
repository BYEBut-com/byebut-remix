import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ideSearch } from '@/components/ide/ideSearch';

const meta: Meta<typeof ideSearch> = {
  title: 'Components/fuzzyMatchScore',
  component: ideSearch,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ideSearch>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
