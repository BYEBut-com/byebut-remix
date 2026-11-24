import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { RiskDisclaimer } from '@/components/sections/RiskDisclaimer';

const meta: Meta<typeof RiskDisclaimer> = {
  title: 'Components/RiskDisclaimer',
  component: RiskDisclaimer,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof RiskDisclaimer>;

export const Default: Story = {
  args: {
    className: undefined,
    compact: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
