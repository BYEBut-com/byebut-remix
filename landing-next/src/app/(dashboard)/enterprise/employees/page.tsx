import type { Metadata } from 'next';
import {
  Users,
  Briefcase,
  TrendingUp,
  ShieldCheck,
  Plus,
  MoreHorizontal,
  Mail,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui';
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
  title: 'Employees | ByeBut Enterprise',
  description: 'Manage employee devices and monitor productivity analytics',
};

// ── Inline avatar ─────────────────────────────────────────────────────────────

function Avatar({ initials, alt }: { initials: string; alt: string }) {
  return (
    <span
      aria-label={alt}
      className="inline-flex h-8 w-8 shrink-0 select-none items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground"
    >
      {initials}
    </span>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function EnterpriseEmployeesPage() {
  const employees = [
    {
      initials: 'JD',
      name: 'John Doe',
      email: 'john.doe@company.com',
      department: 'Engineering',
      role: 'Software Engineer',
      devices: 3,
      active: 3,
      score: 92,
      tier: 'High',
      tierColor: 'bg-emerald-500',
    },
    {
      initials: 'JS',
      name: 'Jane Smith',
      email: 'jane.smith@company.com',
      department: 'Product',
      role: 'Product Manager',
      devices: 2,
      active: 2,
      score: 89,
      tier: 'High',
      tierColor: 'bg-emerald-500',
    },
    {
      initials: 'MR',
      name: 'Mike Rodriguez',
      email: 'mike.rodriguez@company.com',
      department: 'Design',
      role: 'UX Designer',
      devices: 2,
      active: 1,
      score: 76,
      tier: 'Medium',
      tierColor: 'bg-amber-500',
    },
  ] as const;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Employees</h1>
          <p className="text-muted-foreground">
            Manage employee devices and monitor productivity metrics
          </p>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Add Employee
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Add New Employee</DialogTitle>
              <DialogDescription>
                Add a new employee to your enterprise account. Assign department and role.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <label htmlFor="emp-name" className="text-sm font-medium leading-none">
                  Full Name
                </label>
                <Input id="emp-name" placeholder="Enter employee name" />
              </div>
              <div className="space-y-2">
                <label htmlFor="emp-email" className="text-sm font-medium leading-none">
                  Email Address
                </label>
                <Input id="emp-email" type="email" placeholder="employee@company.com" />
              </div>
              <div className="space-y-2">
                <label htmlFor="emp-dept" className="text-sm font-medium leading-none">
                  Department
                </label>
                <select
                  id="emp-dept"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {['Engineering', 'Product', 'Design', 'Marketing', 'Sales', 'HR', 'Finance'].map(
                    (d) => (
                      <option key={d}>{d}</option>
                    )
                  )}
                </select>
              </div>
              <div className="space-y-2">
                <label htmlFor="emp-role" className="text-sm font-medium leading-none">
                  Role
                </label>
                <select
                  id="emp-role"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {['Employee', 'Manager', 'Admin'].map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button type="submit">Add Employee</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        {[
          { label: 'Total Employees', value: '124', sub: '+8 this month', Icon: Users },
          { label: 'Active Devices', value: '348', sub: 'Across all employees', Icon: Briefcase },
          {
            label: 'Avg Productivity',
            value: '87%',
            sub: 'Based on last 7 days',
            Icon: TrendingUp,
          },
          { label: 'Compliance', value: '94%', sub: 'Policy adherence rate', Icon: ShieldCheck },
        ].map(({ label, value, sub, Icon }) => (
          <Card key={label}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{label}</CardTitle>
              <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{value}</div>
              <p className="text-xs text-muted-foreground">{sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Department breakdown */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Employees by Department</CardTitle>
            <CardDescription>Distribution of employees across departments</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[
                { dept: 'Engineering', count: 45, pct: 36 },
                { dept: 'Product', count: 22, pct: 18 },
                { dept: 'Design', count: 18, pct: 15 },
                { dept: 'Marketing', count: 15, pct: 12 },
                { dept: 'Sales', count: 12, pct: 10 },
                { dept: 'Other', count: 12, pct: 9 },
              ].map((item) => (
                <div key={item.dept} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span>{item.dept}</span>
                    <span className="font-medium">{item.count} employees</span>
                  </div>
                  <div
                    className="h-2 rounded-full bg-secondary"
                    role="progressbar"
                    aria-valuenow={item.pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${item.dept} ${item.pct}%`}
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Productivity Trends</CardTitle>
            <CardDescription>Weekly productivity metrics</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col items-center justify-center py-8 gap-2 text-center">
              <TrendingUp className="h-12 w-12 text-emerald-500" aria-hidden="true" />
              <p className="text-muted-foreground">Productivity analytics dashboard coming soon</p>
              <p className="text-sm text-muted-foreground">
                Manager and admin roles can view detailed analytics
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Employees table */}
      <Card>
        <CardHeader>
          <CardTitle>Employee Devices</CardTitle>
          <CardDescription>
            Manage devices and monitor productivity for all employees
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-3 pr-4 font-medium">Name</th>
                  <th className="pb-3 pr-4 font-medium">Department</th>
                  <th className="pb-3 pr-4 font-medium">Role</th>
                  <th className="pb-3 pr-4 font-medium">Devices</th>
                  <th className="pb-3 pr-4 font-medium">Productivity</th>
                  <th className="pb-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((emp) => (
                  <tr key={emp.email} className="border-b last:border-0">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <Avatar initials={emp.initials} alt={emp.name} />
                        <div>
                          <div className="font-medium">{emp.name}</div>
                          <div className="text-xs text-muted-foreground">{emp.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4">{emp.department}</td>
                    <td className="py-3 pr-4">{emp.role}</td>
                    <td className="py-3 pr-4">
                      {emp.active}/{emp.devices}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2">
                        <Badge className={emp.tierColor}>{emp.tier}</Badge>
                        <span className="font-medium">{emp.score}%</span>
                      </div>
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" aria-label={`Email ${emp.name}`}>
                          <Mail className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`More options for ${emp.name}`}
                        >
                          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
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
