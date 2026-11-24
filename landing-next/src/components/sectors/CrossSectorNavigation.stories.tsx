import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CrossSectorNavigation } from '@/components/sectors/CrossSectorNavigation';

const meta: Meta<typeof CrossSectorNavigation> = {
  title: 'Components/CrossSectorNavigation',
  component: CrossSectorNavigation,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CrossSectorNavigation>;

export const Default: Story = {
  args: {
    currentSegment: undefined,
    title: undefined,
    maxSectors: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
