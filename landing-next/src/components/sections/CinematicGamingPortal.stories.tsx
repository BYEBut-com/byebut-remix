import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CinematicGamingPortal } from '@/components/sections/CinematicGamingPortal';

const meta: Meta<typeof CinematicGamingPortal> = {
  title: 'Components/CinematicGamingPortal',
  component: CinematicGamingPortal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CinematicGamingPortal>;

export const Default: Story = {
  args: {
    segment: undefined,
    onExplore: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
