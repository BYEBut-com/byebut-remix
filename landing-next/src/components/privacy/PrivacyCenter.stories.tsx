import type { Meta, StoryObj } from '@storybook/react';
import { PrivacyCenter } from '@/components/privacy\PrivacyCenter.tsx';

const meta: Meta<typeof PrivacyCenter> = {
  title: 'Components/PrivacyCenter',
  component: PrivacyCenter,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PrivacyCenter>;

export const Default: Story = {
  args: {
    currentLang: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
