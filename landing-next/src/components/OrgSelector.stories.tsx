import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { OrgSelector } from '@/components/OrgSelector';

const meta: Meta<typeof OrgSelector> = {
  title: 'Components/OrgSelector',
  component: OrgSelector,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof OrgSelector>;

export const Default: Story = {
  args: {
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
