import type { Metadata } from 'next';
import { Users, BookOpen, Laptop, Plus, MoreHorizontal, Calendar } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui';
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
  title: 'Students | ByeBut School',
  description: 'Manage student devices and monitor classroom device usage',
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

export default function SchoolStudentsPage() {
  const students = [
    {
      initials: 'AL',
      name: 'Alex Johnson',
      email: 'alex.j@school.edu',
      grade: '5th Grade',
      classroom: 'Classroom 101',
      devices: 2,
      active: 2,
      screenTime: '2h 30m',
    },
    {
      initials: 'BM',
      name: 'Brittany Martinez',
      email: 'brittany.m@school.edu',
      grade: '4th Grade',
      classroom: 'Classroom 102',
      devices: 2,
      active: 1,
      screenTime: '1h 45m',
    },
    {
      initials: 'CT',
      name: 'Carlos Thompson',
      email: 'carlos.t@school.edu',
      grade: '6th Grade',
      classroom: 'Classroom 103',
      devices: 2,
      active: 2,
      screenTime: '2h 10m',
    },
  ] as const;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Students</h1>
          <p className="text-muted-foreground">
            Manage student devices and monitor classroom device usage
          </p>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Add Student
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Add New Student</DialogTitle>
              <DialogDescription>
                Add a new student to your school account. Assign classroom and grade level.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <label htmlFor="stu-name" className="text-sm font-medium leading-none">
                  Full Name
                </label>
                <Input id="stu-name" placeholder="Enter student name" />
              </div>
              <div className="space-y-2">
                <label htmlFor="stu-email" className="text-sm font-medium leading-none">
                  Student Email
                </label>
                <Input id="stu-email" type="email" placeholder="student@school.edu" />
              </div>
              <div className="space-y-2">
                <label htmlFor="stu-grade" className="text-sm font-medium leading-none">
                  Grade Level
                </label>
                <select
                  id="stu-grade"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="">Select grade...</option>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                    <option key={g} value={g}>
                      {g === 1 ? '1st' : g === 2 ? '2nd' : g === 3 ? '3rd' : `${g}th`} Grade
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label htmlFor="stu-class" className="text-sm font-medium leading-none">
                  Classroom
                </label>
                <select
                  id="stu-class"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="">Select classroom...</option>
                  <option>Classroom 101 — Ms. Johnson</option>
                  <option>Classroom 102 — Mr. Smith</option>
                  <option>Classroom 103 — Ms. Williams</option>
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button type="submit">Add Student</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Students</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">284</div>
            <p className="text-xs text-muted-foreground">Across 12 classrooms</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Devices</CardTitle>
            <Laptop className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">421</div>
            <p className="text-xs text-muted-foreground">School-managed devices</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Screen Time</CardTitle>
            <BookOpen className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">2h 15m</div>
            <p className="text-xs text-muted-foreground">Daily average</p>
          </CardContent>
        </Card>
      </div>

      {/* Classroom summary cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {[
          {
            name: 'Classroom 101',
            teacher: 'Ms. Johnson',
            students: 24,
            devices: 24,
            avg: '2h 30m',
          },
          { name: 'Classroom 102', teacher: 'Mr. Smith', students: 22, devices: 22, avg: '1h 45m' },
          {
            name: 'Classroom 103',
            teacher: 'Ms. Williams',
            students: 26,
            devices: 26,
            avg: '2h 10m',
          },
        ].map((c) => (
          <Card key={c.name} className="hover:shadow-lg transition-shadow">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" />
                {c.name}
              </CardTitle>
              <CardDescription>{c.teacher} — Teacher</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-lg bg-secondary p-3 text-center">
                  <div className="text-2xl font-bold">{c.students}</div>
                  <div className="text-xs text-muted-foreground">Students</div>
                </div>
                <div className="rounded-lg bg-secondary p-3 text-center">
                  <div className="text-2xl font-bold">{c.devices}</div>
                  <div className="text-xs text-muted-foreground">Devices</div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2">
                <div className="text-sm text-muted-foreground">
                  Avg Screen Time: <span className="font-medium">{c.avg}</span>
                </div>
                <Button variant="ghost" size="sm">
                  View Details
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Students table */}
      <Card>
        <CardHeader>
          <CardTitle>Student Devices</CardTitle>
          <CardDescription>Manage devices and monitor usage for all students</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-3 pr-4 font-medium">Name</th>
                  <th className="pb-3 pr-4 font-medium">Grade</th>
                  <th className="pb-3 pr-4 font-medium">Classroom</th>
                  <th className="pb-3 pr-4 font-medium">Devices</th>
                  <th className="pb-3 pr-4 font-medium">Screen Time</th>
                  <th className="pb-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.email} className="border-b last:border-0">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <Avatar initials={s.initials} alt={s.name} />
                        <div>
                          <div className="font-medium">{s.name}</div>
                          <div className="text-xs text-muted-foreground">{s.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4">{s.grade}</td>
                    <td className="py-3 pr-4">{s.classroom}</td>
                    <td className="py-3 pr-4">
                      {s.active}/{s.devices}
                    </td>
                    <td className="py-3 pr-4 font-medium">{s.screenTime}</td>
                    <td className="py-3 text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" aria-label={`View grades for ${s.name}`}>
                          <BookOpen className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <Button variant="ghost" size="sm" aria-label={`View devices for ${s.name}`}>
                          <Laptop className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Usage history for ${s.name}`}
                        >
                          <Calendar className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <Button variant="ghost" size="sm" aria-label={`More options for ${s.name}`}>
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
