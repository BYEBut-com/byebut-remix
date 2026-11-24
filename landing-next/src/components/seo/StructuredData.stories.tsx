import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { StructuredData } from '@/components/seo/StructuredData';

const meta: Meta<typeof StructuredData> = {
  title: 'Components/StructuredData',
  component: StructuredData,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof StructuredData>;

export const Default: Story = {
  args: {
    type: undefined,
    data: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
