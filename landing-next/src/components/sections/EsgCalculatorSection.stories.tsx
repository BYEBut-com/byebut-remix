import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { EsgCalculatorSection } from '@/components/sections/EsgCalculatorSection';

const meta: Meta<typeof EsgCalculatorSection> = {
  title: 'Components/API_URL',
  component: EsgCalculatorSection_URL,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof EsgCalculatorSection>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
