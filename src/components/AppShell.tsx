import { Link, useLocation } from '@tanstack/react-router'
import {
  Building2,
  LayoutDashboard,
  Menu,
  Package,
  Settings,
  Target,
  Users,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'


const navItems = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/contacts', label: 'Contacts', icon: Users },
  { href: '/organizations', label: 'Organizations', icon: Building2 },
  { href: '/leads', label: 'Leads', icon: Target },
  { href: '/procurement', label: 'Procurement', icon: Package },
  { href: '/funnel', label: 'Sales Funnel', icon: Target },
  { href: '/settings', label: 'Settings', icon: Settings },
]

function NavLink({
  href,
  label,
  icon: Icon,
  isActive,
  onClick,
}: {
  href: string
  label: string
  icon: typeof LayoutDashboard
  isActive: boolean
  onClick?: () => void
}) {
  return (
    <Link
      to={href}
      onClick={onClick}
      className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
        isActive
          ? 'bg-primary text-primary-foreground'
          : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
      }`}
    >
      <Icon className="h-4 w-4" />
      {label}
    </Link>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [isMounted, setIsMounted] = useState(false)
  const [UserButton, setUserButton] = useState<any>(null)
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    setIsMounted(true)
    // Dynamically import Clerk's UserButton on client-side only
    import('@clerk/tanstack-react-start').then((mod) => {
      setUserButton(() => mod.UserButton)
    })
  }, [])

  // During SSR or before mount, just render children without shell
  if (!isMounted) {
    return <>{children}</>
  }

  // Render layout - UserButton will be dynamically loaded
  return (
    <div className="min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside className="fixed left-0 top-0 z-40 hidden h-screen w-64 border-r bg-card lg:block">
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center border-b px-6">
            <Link to="/" className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
                <span className="text-sm font-bold text-primary-foreground">
                  SE
                </span>
              </div>
              <span className="text-lg font-semibold">SmartEd CRM</span>
            </Link>
          </div>
          <ScrollArea className="flex-1 px-3 py-4">
            <nav className="space-y-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.href}
                  {...item}
                  isActive={
                    item.href === '/procurement'
                      ? location.pathname.startsWith('/procurement')
                      : location.pathname === item.href
                  }
                />
              ))}
            </nav>
          </ScrollArea>
          <Separator />
          <div className="p-4">
            <div className="flex items-center gap-3">
              {UserButton && <UserButton afterSignOutUrl="/auth/sign-in" />}
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="fixed top-0 left-0 right-0 z-30 flex h-16 items-center border-b bg-background px-4 lg:hidden">
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-64 p-0">
            <div className="flex h-full flex-col">
              <div className="flex h-16 items-center border-b px-6">
                <span className="text-lg font-semibold">SmartEd CRM</span>
              </div>
              <ScrollArea className="flex-1 px-3 py-4">
                <nav className="space-y-1">
                  {navItems.map((item) => (
                    <NavLink
                      key={item.href}
                      {...item}
                      isActive={
                        item.href === '/procurement'
                          ? location.pathname.startsWith('/procurement')
                          : location.pathname === item.href
                      }
                      onClick={() => setMobileOpen(false)}
                    />
                  ))}
                </nav>
              </ScrollArea>
              <Separator />
              <div className="p-4">
                <div className="flex items-center gap-3">
                  {UserButton && <UserButton afterSignOutUrl="/auth/sign-in" />}
                </div>
              </div>
            </div>
          </SheetContent>
        </Sheet>
        <Link to="/" className="ml-3 text-lg font-semibold">
          SmartEd CRM
        </Link>
        <div className="ml-auto">
          {UserButton && <UserButton afterSignOutUrl="/auth/sign-in" />}
        </div>
      </header>

      {/* Main Content */}
      <main className="lg:pl-64">
        <div className="pt-16 lg:pt-0">{children}</div>
      </main>
    </div>
  )
}
