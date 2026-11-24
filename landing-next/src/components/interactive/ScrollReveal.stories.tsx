import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ScrollReveal } from '@/components/interactive/ScrollReveal';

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
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
