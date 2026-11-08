import type { Meta, StoryObj } from '@storybook/react';
import { CollapsibleSearch } from '@/components/mobile\CollapsibleSearch.tsx';

const meta: Meta<typeof CollapsibleSearch> = {
  title: 'Components/CollapsibleSearch',
  component: CollapsibleSearch,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CollapsibleSearch>;

export const Default: Story = {
  args: {
    onSearch: undefined,
    placeholder: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
