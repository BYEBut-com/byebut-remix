import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { I18nProvider } from '@/components/I18nProvider';

const meta: Meta<typeof I18nProvider> = {
  title: 'Components/I18nProvider',
  component: I18nProvider18nProvider18nProvider,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof I18nProvider>;

export const Default: Story = {
  args: {
    children: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
