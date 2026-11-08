import type { Meta, StoryObj } from '@storybook/react';
import { InnovationHub } from '@/components/innovation\InnovationHub.tsx';

const meta: Meta<typeof InnovationHub> = {
  title: 'Components/InnovationHub',
  component: InnovationHub,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof InnovationHub>;

export const Default: Story = {
  args: {
    currentSector: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
