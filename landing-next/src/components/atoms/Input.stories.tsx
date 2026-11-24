import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Input } from '@/components/atoms/Input';

const meta: Meta<typeof Input> = {
  title: 'Components/Input',
  component: Input,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Input>;

export const Default: Story = {
  args: {
    className: undefined,
    label: undefined,
    error: undefined,
    prefix: undefined,
    suffix: undefined,
    ref: undefined,
    type: undefined,
    placeholder: undefined,
    value: undefined,
    onChange: undefined,
    disabled: undefined,
    name: undefined,
    id: undefined,
    autoComplete: undefined,
    required: undefined,
    readOnly: undefined,
    maxLength: undefined,
    minLength: undefined,
    pattern: undefined,
    title: undefined,
    key: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
