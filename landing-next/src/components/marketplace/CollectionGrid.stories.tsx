import type { Meta, StoryObj } from '@storybook/react';
import { CollectionGrid } from '@/components/marketplace\CollectionGrid.tsx';

const meta: Meta<typeof CollectionGrid> = {
  title: 'Components/CollectionGrid',
  component: CollectionGrid,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CollectionGrid>;

export const Default: Story = {
  args: {
    accountId: undefined,
    memberId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
