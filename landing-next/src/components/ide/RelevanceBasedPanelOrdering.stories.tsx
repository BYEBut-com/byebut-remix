import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { RelevanceBasedPanelOrdering } from '@/components/ide/RelevanceBasedPanelOrdering';

const meta: Meta<typeof RelevanceBasedPanelOrdering> = {
  title: 'Components/useRelevanceBasedOrdering',
  component: RelevanceBasedPanelOrdering,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof RelevanceBasedPanelOrdering>;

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
