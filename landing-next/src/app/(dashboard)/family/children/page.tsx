import type { Metadata } from 'next';
import {
  Users,
  Clock,
  Shield,
  Plus,
  MoreHorizontal,
  Edit,
  Trash2,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

export const metadata: Metadata = {
  title: 'Children | ByeBut',
  description: "Manage your children's devices and screen time limits",
};

// ── Inline avatar (no separate component available) ──────────────────────────

function Avatar({ initials, src, alt }: { initials: string; src?: string; alt: string }) {
  return (
    <span
      aria-label={alt}
      className="inline-flex h-8 w-8 shrink-0 select-none items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground overflow-hidden"
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className="h-full w-full object-cover" />
      ) : (
        initials
      )}
    </span>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function ChildrenPage() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Children</h1>
          <p className="text-muted-foreground">
            Manage your children&rsquo;s devices, screen time limits, and parental controls
          </p>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Add Child
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Add New Child</DialogTitle>
              <DialogDescription>
                Add a new child to your family account. Configure age-based presets or manual
                settings.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <label htmlFor="child-name" className="text-sm font-medium leading-none">
                  Child Name
                </label>
                <Input id="child-name" placeholder="Enter child's name" />
              </div>
              <div className="space-y-2">
                <label htmlFor="child-age" className="text-sm font-medium leading-none">
                  Age
                </label>
                <Input id="child-age" type="number" min="0" max="18" placeholder="Enter age" />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium leading-none">Preset Configuration</p>
                <div className="grid gap-2">
                  {[
                    { range: '0-5', label: 'Toddlers', screenTime: '1h/day', bedTime: '8:00 PM' },
                    { range: '6-12', label: 'Children', screenTime: '2h/day', bedTime: '9:00 PM' },
                    { range: '13-17', label: 'Teens', screenTime: '4h/day', bedTime: '10:00 PM' },
                  ].map((preset) => (
                    <div
                      key={preset.range}
                      className="flex items-center justify-between rounded-md border p-3 hover:bg-accent"
                    >
                      <div>
                        <p className="text-sm font-medium">{preset.label}</p>
                        <p className="text-xs text-muted-foreground">
                          Screen time: {preset.screenTime} · Bedtime: {preset.bedTime}
                        </p>
                      </div>
                      <Button variant="outline" size="sm">
                        Select
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="submit">Save Child</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Children</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">3</div>
            <p className="text-xs text-muted-foreground">+1 this month</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Screen Time Limit</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">7h</div>
            <p className="text-xs text-muted-foreground">Daily limit across all devices</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Controls</CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">12</div>
            <p className="text-xs text-muted-foreground">Active parental controls</p>
          </CardContent>
        </Card>
      </div>

      {/* Children table */}
      <Card>
        <CardHeader>
          <CardTitle>Children Devices</CardTitle>
          <CardDescription>
            Manage devices and screen time limits for each child
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-3 pr-4 font-medium">Name</th>
                  <th className="pb-3 pr-4 font-medium">Age</th>
                  <th className="pb-3 pr-4 font-medium">Devices</th>
                  <th className="pb-3 pr-4 font-medium">Screen Time Limit</th>
                  <th className="pb-3 pr-4 font-medium">Active Controls</th>
                  <th className="pb-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {[
                  {
                    initials: 'JS',
                    name: 'Juan Smith',
                    email: 'user@example.com',
                    age: 10,
                    devices: ['Phone', 'Tablet'],
                    limit: '2h/day',
                    controls: ['Curfew', 'App Block'],
                  },
                  {
                    initials: 'MS',
                    name: 'María Smith',
                    email: 'user2@example.com',
                    age: 7,
                    devices: ['Tablet'],
                    limit: '1h/day',
                    controls: ['Curfew'],
                  },
                  {
                    initials: 'AS',
                    name: 'Ana Smith',
                    email: 'user3@example.com',
                    age: 15,
                    devices: ['Phone', 'Computer'],
                    limit: '4h/day',
                    controls: ['Curfew', 'App Block', 'Website Filter'],
                  },
                ].map((child) => (
                  <tr key={child.email} className="border-b last:border-0">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <Avatar initials={child.initials} alt={child.name} />
                        <div>
                          <div className="font-medium">{child.name}</div>
                          <div className="text-xs text-muted-foreground">{child.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4">{child.age}</td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap gap-1">
                        {child.devices.map((d) => (
                          <Badge key={d} variant="secondary">
                            {d}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 pr-4">{child.limit}</td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap gap-1">
                        {child.controls.map((c) => (
                          <Badge key={c} variant="outline">
                            {c}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" aria-label={`Edit ${child.name}`}>
                          <Edit className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Parental controls for ${child.name}`}
                        >
                          <Shield className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Remove ${child.name}`}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
