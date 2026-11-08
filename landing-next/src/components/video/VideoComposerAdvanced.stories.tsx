import type { Meta, StoryObj } from '@storybook/react';
import { VideoComposerAdvanced } from '@/components/video\VideoComposerAdvanced.tsx';

const meta: Meta<typeof VideoComposerAdvanced> = {
  title: 'Components/VideoComposerAdvanced',
  component: VideoComposerAdvanced,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VideoComposerAdvanced>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
