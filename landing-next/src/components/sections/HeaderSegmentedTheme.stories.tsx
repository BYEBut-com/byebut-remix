import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';

const meta: Meta<typeof HeaderSegmentedTheme> = {
  title: 'Components/HeaderSegmentedTheme',
  component: HeaderSegmentedTheme,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof HeaderSegmentedTheme>;

export const Default: Story = {
  args: {
    segment: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
