import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { TemplateSelector } from '@/components/ide/generator/TemplateSelector';

const meta: Meta<typeof TemplateSelector> = {
  title: 'Components/TemplateSelector',
  component: TemplateSelector,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof TemplateSelector>;

export const Default: Story = {
  args: {
    onSelect: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
