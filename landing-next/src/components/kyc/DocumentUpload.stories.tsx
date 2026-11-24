import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DocumentUpload } from '@/components/kyc/DocumentUpload';

const meta: Meta<typeof DocumentUpload> = {
  title: 'Components/DocumentUpload',
  component: DocumentUpload,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DocumentUpload>;

export const Default: Story = {
  args: {
    data: undefined,
    onUpdate: undefined,
    documentType: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
