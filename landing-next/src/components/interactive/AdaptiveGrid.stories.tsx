import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AdaptiveGrid } from '@/components/interactive/AdaptiveGrid';

const meta: Meta<typeof AdaptiveGrid> = {
  title: 'Components/AdaptiveGrid',
  component: AdaptiveGrid,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AdaptiveGrid>;

export const Default: Story = {
  args: {
    children: undefined,
    cols: undefined,
    mobile: undefined,
    tablet: undefined,
    desktop: undefined,
    wide: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
