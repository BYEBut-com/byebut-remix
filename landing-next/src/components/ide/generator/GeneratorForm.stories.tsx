import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { GeneratorForm } from '@/components/ide/generator/GeneratorForm';

const meta: Meta<typeof GeneratorForm> = {
  title: 'Components/GeneratorForm',
  component: GeneratorForm,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof GeneratorForm>;

export const Default: Story = {
  args: {
    template: undefined,
    onGenerate: undefined,
    onBack: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
