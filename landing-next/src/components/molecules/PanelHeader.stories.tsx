import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PanelHeader } from '@/components/molecules/PanelHeader';

const meta: Meta<typeof PanelHeader> = {
  title: 'Components/PanelHeader',
  component: PanelHeader,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PanelHeader>;

export const Default: Story = {
  args: {
    title: undefined,
    subtitle: undefined,
    status: undefined,
    actions: undefined,
    icon: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
