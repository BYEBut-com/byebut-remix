import type { Meta, StoryObj } from '@storybook/react';
import { StructuredData } from '@/components/seo\StructuredData.tsx';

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
