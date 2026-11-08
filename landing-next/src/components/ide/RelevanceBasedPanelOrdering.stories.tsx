import type { Meta, StoryObj } from '@storybook/react';
import { useRelevanceBasedOrdering } from '@/components/ide\RelevanceBasedPanelOrdering.tsx';

const meta: Meta<typeof useRelevanceBasedOrdering> = {
  title: 'Components/useRelevanceBasedOrdering',
  component: useRelevanceBasedOrdering,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof useRelevanceBasedOrdering>;

export const Default: Story = {
  args: {
    panels: undefined,
    scores: undefined,
    onPanelMove: undefined,
    onResetOrder: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
