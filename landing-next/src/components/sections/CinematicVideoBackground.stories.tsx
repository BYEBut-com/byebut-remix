import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CinematicVideoBackground } from '@/components/sections/CinematicVideoBackground';

const meta: Meta<typeof CinematicVideoBackground> = {
  title: 'Components/CinematicVideoBackground',
  component: CinematicVideoBackground,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CinematicVideoBackground>;

export const Default: Story = {
  args: {
    segment: undefined,
    className: undefined,
    opacity: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
