import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ThemeSwitcher } from '@/components/interactive/ThemeSwitcher';

const meta: Meta<typeof ThemeSwitcher> = {
  title: 'Components/ThemeSwitcher',
  component: ThemeSwitcher,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ThemeSwitcher>;

export const Default: Story = {
  args: {
    className: undefined,
    onThemeChange: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
