import { type ReactNode } from 'react';
import Link from 'next/link';
import { 
  LayoutDashboard, 
  Smartphone, 
  Leaf, 
  ShoppingBag,
  Users,
  Settings,
  Menu,
  Bell,
  User
} from 'lucide-react';

/**
 * DashboardShell Component (RSC)
 * Main dashboard container with navigation, sidebar, and header
 * Provides the shell structure for all dashboard pages
 */
export function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-16 items-center">
          {/* Logo */}
          <Link href="/" className="mr-6 flex items-center space-x-2">
            <span className="font-bold text-xl">ByeBut</span>
          </Link>

          {/* Account Switcher - Placeholder */}
          <div className="flex-1 flex items-center space-x-4">
            <button className="flex items-center space-x-2 rounded-md border px-3 py-2 text-sm hover:bg-accent">
              <User className="h-4 w-4" />
              <span>My Account</span>
            </button>
          </div>

          {/* Right Actions */}
          <div className="flex items-center space-x-4">
            {/* Notifications */}
            <button className="relative rounded-md p-2 hover:bg-accent">
              <Bell className="h-5 w-5" />
              <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-primary" />
            </button>

            {/* User Menu */}
            <button className="rounded-full h-8 w-8 bg-primary flex items-center justify-center text-primary-foreground">
              <User className="h-4 w-4" />
            </button>

            {/* Mobile Menu Toggle */}
            <button className="md:hidden rounded-md p-2 hover:bg-accent">
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout with Sidebar */}
      <div className="container flex-1 items-start md:grid md:grid-cols-[220px_minmax(0,1fr)] md:gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-10">
        {/* Sidebar Navigation */}
        <aside className="fixed top-16 z-30 hidden h-[calc(100vh-4rem)] w-full shrink-0 md:sticky md:block border-r">
          <nav className="flex flex-col space-y-1 p-4">
            <NavItem href="/dashboard" icon={<LayoutDashboard className="h-5 w-5" />}>
              Overview
            </NavItem>
            
            <NavItem href="/dashboard/devices" icon={<Smartphone className="h-5 w-5" />}>
              Devices
            </NavItem>
            
            <NavItem href="/dashboard/carbon" icon={<Leaf className="h-5 w-5" />}>
              Carbon Tracking
            </NavItem>
            
            <NavItem href="/dashboard/marketplace" icon={<ShoppingBag className="h-5 w-5" />}>
              Marketplace
            </NavItem>
            
            <NavItem href="/dashboard/family" icon={<Users className="h-5 w-5" />}>
              Family
            </NavItem>

            <div className="my-4 border-t" />
            
            <NavItem href="/dashboard/settings" icon={<Settings className="h-5 w-5" />}>
              Settings
            </NavItem>
          </nav>
        </aside>

        {/* Main Content Area */}
        <main className="flex w-full flex-col overflow-hidden py-6">
          {children}
        </main>
      </div>
    </div>
  );
}

/**
 * NavItem Component
 * Navigation link item with icon and label
 */
function NavItem({
  href,
  icon,
  children,
}: {
  href: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex items-center space-x-3 rounded-md px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
    >
      {icon}
      <span>{children}</span>
    </Link>
  );
}
