import type { Meta, StoryObj } from '@storybook/react';
import { InnovationMotorsShowcase } from '@/components/sections\InnovationMotorsShowcase.tsx';

const meta: Meta<typeof InnovationMotorsShowcase> = {
  title: 'Components/InnovationMotorsShowcase',
  component: InnovationMotorsShowcase,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof InnovationMotorsShowcase>;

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
