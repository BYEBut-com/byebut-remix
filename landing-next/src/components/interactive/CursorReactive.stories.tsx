import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CursorReactive } from '@/components/interactive/CursorReactive';

const meta: Meta<typeof CursorReactive> = {
  title: 'Components/CursorReactive',
  component: CursorReactive,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CursorReactive>;

export const Default: Story = {
  args: {
    children: undefined,
    className: undefined,
    tiltStrength: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
