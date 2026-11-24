import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { OptimizedThumbnail } from '@/components/video/OptimizedThumbnail';

const meta: Meta<typeof OptimizedThumbnail> = {
  title: 'Components/OptimizedThumbnail',
  component: OptimizedThumbnail,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof OptimizedThumbnail>;

export const Default: Story = {
  args: {
    src: undefined,
    alt: undefined,
    width: undefined,
    height: undefined,
    className: undefined,
    onClick: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
