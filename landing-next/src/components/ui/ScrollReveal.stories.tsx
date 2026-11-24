import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ScrollReveal } from '@/components/ui/ScrollReveal';

const meta: Meta<typeof ScrollReveal> = {
  title: 'Components/ScrollReveal',
  component: ScrollReveal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ScrollReveal>;

export const Default: Story = {
  args: {
    children: undefined,
    direction: undefined,
    delay: undefined,
    threshold: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
