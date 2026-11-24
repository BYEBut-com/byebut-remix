import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CollectionGrid } from '@/components/marketplace/CollectionGrid';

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
