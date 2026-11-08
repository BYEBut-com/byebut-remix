import type { Meta, StoryObj } from '@storybook/react';
import { EnforcementLevelIndicator } from '@/components/dashboard\EnforcementLevelIndicator.tsx';

const meta: Meta<typeof EnforcementLevelIndicator> = {
  title: 'Components/EnforcementLevelIndicator',
  component: EnforcementLevelIndicator,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof EnforcementLevelIndicator>;

export const Default: Story = {
  args: {
    level: undefined,
    onChange: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
