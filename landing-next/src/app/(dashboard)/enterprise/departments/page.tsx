import type { Metadata } from 'next';
import { Building2, Users, Plus, MoreHorizontal, Settings } from 'lucide-react';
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
  title: 'Departments | ByeBut Enterprise',
  description: 'Manage departments and their device configurations',
};

const DEPARTMENTS = [
  { name: 'Engineering', employees: 45, devices: 120, manager: 'John Doe' },
  { name: 'Product', employees: 22, devices: 55, manager: 'Jane Smith' },
  { name: 'Design', employees: 18, devices: 42, manager: 'Mike Johnson' },
  { name: 'Marketing', employees: 15, devices: 38, manager: 'Sarah Williams' },
  { name: 'Sales', employees: 12, devices: 28, manager: 'Tom Brown' },
  { name: 'HR', employees: 8, devices: 16, manager: 'Lisa Anderson' },
  { name: 'Finance', employees: 10, devices: 24, manager: 'Robert Taylor' },
  { name: 'Support', employees: 4, devices: 9, manager: 'Emily White' },
] as const;

export default function EnterpriseDepartmentsPage() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Departments</h1>
          <p className="text-muted-foreground">
            Manage departments and their device configurations
          </p>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Create Department
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Create New Department</DialogTitle>
              <DialogDescription>
                Create a new department to group employees and manage their devices collectively.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <label htmlFor="dept-name" className="text-sm font-medium leading-none">
                  Department Name
                </label>
                <Input id="dept-name" placeholder="e.g., Engineering" />
              </div>
              <div className="space-y-2">
                <label htmlFor="dept-desc" className="text-sm font-medium leading-none">
                  Description
                </label>
                <Input id="dept-desc" placeholder="Department description" />
              </div>
              <div className="space-y-2">
                <label htmlFor="dept-manager" className="text-sm font-medium leading-none">
                  Department Manager
                </label>
                <select
                  id="dept-manager"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="">Select a manager...</option>
                  <option>John Doe — Engineering Manager</option>
                  <option>Jane Smith — Product Manager</option>
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button type="submit">Create Department</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Departments</CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">8</div>
            <p className="text-xs text-muted-foreground">Active departments</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Employees</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">124</div>
            <p className="text-xs text-muted-foreground">Across all departments</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Devices</CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">348</div>
            <p className="text-xs text-muted-foreground">Company devices</p>
          </CardContent>
        </Card>
      </div>

      {/* Departments grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {DEPARTMENTS.map((dept) => (
          <Card key={dept.name} className="hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-primary" aria-hidden="true" />
                    {dept.name}
                  </CardTitle>
                  <CardDescription>{dept.manager} — Manager</CardDescription>
                </div>
                <Badge>Active</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-lg bg-secondary p-3 text-center">
                  <div className="text-2xl font-bold">{dept.employees}</div>
                  <div className="text-xs text-muted-foreground">Employees</div>
                </div>
                <div className="rounded-lg bg-secondary p-3 text-center">
                  <div className="text-2xl font-bold">{dept.devices}</div>
                  <div className="text-xs text-muted-foreground">Devices</div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2">
                <div className="text-sm text-muted-foreground">
                  Compliance:{' '}
                  <span className="font-medium text-emerald-600">94%</span>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Configure ${dept.name}`}
                  >
                    <Settings className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`More options for ${dept.name}`}
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
