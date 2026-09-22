// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\app\(dashboard)\school\classrooms\page.tsx
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

import type { Metadata } from 'next';
import { BookOpen, Users, Laptop, Plus, MoreHorizontal } from 'lucide-react';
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

// Constants
const PAGE_TITLE = 'Classrooms | ByeBut School';
const PAGE_DESCRIPTION = 'Manage classrooms, students, and device configurations';

interface Classroom {
  name: string;
  teacher: string;
  students: number;
  devices: number;
  avg: string;
  pct: number;
}

const CLASSROOMS: readonly Classroom[] = [
  { name: 'Classroom 101', teacher: 'Ms. Johnson', students: 24, devices: 24, avg: '2h 30m', pct: 70 },
  { name: 'Classroom 102', teacher: 'Mr. Smith', students: 22, devices: 22, avg: '1h 45m', pct: 55 },
  { name: 'Classroom 103', teacher: 'Ms. Williams', students: 26, devices: 26, avg: '2h 10m', pct: 65 },
  { name: 'Classroom 104', teacher: 'Mr. Davis', students: 20, devices: 20, avg: '1h 55m', pct: 60 },
  { name: 'Classroom 105', teacher: 'Ms. Martinez', students: 18, devices: 18, avg: '2h 20m', pct: 68 },
  { name: 'Classroom 106', teacher: 'Mr. Wilson', students: 28, devices: 28, avg: '2h 05m', pct: 62 },
] as const;

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
};

export default function SchoolClassroomsPage() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Classrooms</h1>
          <p className="text-muted-foreground">
            Manage classrooms, students, and device configurations
          </p>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Create Classroom
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Create New Classroom</DialogTitle>
              <DialogDescription>
                Create a new classroom to organize students and devices.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <label htmlFor="cls-name" className="text-sm font-medium leading-none">
                  Classroom Name
                </label>
                <Input id="cls-name" placeholder="e.g., Classroom 101" />
              </div>
              <div className="space-y-2">
                <label htmlFor="cls-teacher" className="text-sm font-medium leading-none">
                  Teacher
                </label>
                <Input id="cls-teacher" placeholder="Teacher name" />
              </div>
              <div className="space-y-2">
                <label htmlFor="cls-capacity" className="text-sm font-medium leading-none">
                  Maximum Capacity
                </label>
                <Input
                  id="cls-capacity"
                  type="number"
                  min="1"
                  max="50"
                  placeholder="e.g., 30"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="submit">Create Classroom</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Classrooms</CardTitle>
            <BookOpen className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">12</div>
            <p className="text-xs text-muted-foreground">Active classrooms</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Students</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">284</div>
            <p className="text-xs text-muted-foreground">Across all classrooms</p>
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
      </div>

      {/* Classroom cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {CLASSROOMS.map((cls) => (
          <Card key={cls.name} className="hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" />
                    {cls.name}
                  </CardTitle>
                  <CardDescription>{cls.teacher} — Teacher</CardDescription>
                </div>
                <Badge>Active</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-secondary p-3 text-center">
                  <div className="text-xl font-bold">{cls.students}</div>
                  <div className="text-xs text-muted-foreground">Students</div>
                </div>
                <div className="rounded-lg bg-secondary p-3 text-center">
                  <div className="text-xl font-bold">{cls.devices}</div>
                  <div className="text-xs text-muted-foreground">Devices</div>
                </div>
                <div className="rounded-lg bg-secondary p-3 text-center">
                  <div className="text-base font-bold">{cls.avg}</div>
                  <div className="text-xs text-muted-foreground">Avg</div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2">
                <div className="text-sm text-muted-foreground">
                  Compliance: <span className="font-medium text-emerald-600">96%</span>
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm">
                    View
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`More options for ${cls.name}`}
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Device usage by classroom */}
      <Card>
        <CardHeader>
          <CardTitle>Device Usage by Classroom</CardTitle>
          <CardDescription>Comparison of screen time across different classrooms</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            {CLASSROOMS.map((item) => (
              <div key={item.name} className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{item.name}</span>
                  <span>{item.avg}</span>
                </div>
                <div
                  className="h-2 rounded-full bg-secondary"
                  role="progressbar"
                  aria-valuenow={item.pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${item.name} ${item.pct}% of daily limit`}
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
    </div>
  );
}
