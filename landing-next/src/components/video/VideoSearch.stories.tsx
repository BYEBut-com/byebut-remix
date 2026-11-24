import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { VideoSearch } from '@/components/video/VideoSearch';

const meta: Meta<typeof VideoSearch> = {
  title: 'Components/VideoSearch',
  component: VideoSearch,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VideoSearch>;

export const Default: Story = {
  args: {
    onSearch: undefined,
    onClear: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
