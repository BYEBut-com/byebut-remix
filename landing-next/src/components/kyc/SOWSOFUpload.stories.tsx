import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SOWSOFUpload } from '@/components/kyc/SOWSOFUpload';

const meta: Meta<typeof SOWSOFUpload> = {
  title: 'Components/SOWSOFUpload',
  component: SOWSOFUpload,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SOWSOFUpload>;

export const Default: Story = {
  args: {
    data: undefined,
    onUpdate: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
