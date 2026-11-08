import type { Meta, StoryObj } from '@storybook/react';
import { getColor } from '@/components/ide\PredictionsPanel.tsx';

const meta: Meta<typeof getColor> = {
  title: 'Components/getColor',
  component: getColor,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof getColor>;

export const Default: Story = {
  args: {
    compact: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
