import type { Meta, StoryObj } from '@storybook/react';
import { ScrollAnimatedSection } from '@/components/ui\ScrollAnimatedSection.tsx';

const meta: Meta<typeof ScrollAnimatedSection> = {
  title: 'Components/ScrollAnimatedSection',
  component: ScrollAnimatedSection,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ScrollAnimatedSection>;

export const Default: Story = {
  args: {
    children: undefined,
    animation: undefined,
    threshold: undefined,
    className: undefined,
    delay: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
