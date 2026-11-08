import type { Meta, StoryObj } from '@storybook/react';
import { PlayIcon } from '@/components/ide\DRPSmokeTestPanel.tsx';

const meta: Meta<typeof PlayIcon> = {
  title: 'Components/PlayIcon',
  component: PlayIcon,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PlayIcon>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
