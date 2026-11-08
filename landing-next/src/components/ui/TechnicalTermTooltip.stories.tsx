import type { Meta, StoryObj } from '@storybook/react';
import { TechnicalTermTooltip } from '@/components/ui\TechnicalTermTooltip.tsx';

const meta: Meta<typeof TechnicalTermTooltip> = {
  title: 'Components/TechnicalTermTooltip',
  component: TechnicalTermTooltip,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof TechnicalTermTooltip>;

export const Default: Story = {
  args: {
    term: undefined,
    definition: undefined,
    context: undefined,
    variant: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
