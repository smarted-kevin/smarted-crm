import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useConvexAuth } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { RedirectToSignIn, useUser } from '@clerk/tanstack-react-start'
import {
  Users,
  Building2,
  Target,
  DollarSign,
  ArrowRight,
  Plus,
} from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

export const Route = createFileRoute('/')({
  component: DashboardPage,
})

function DashboardPage() {
  return (
    <DashboardContent />
  )
}

function DashboardContent() {
  const { isAuthenticated: isConvexAuth, isLoading: isConvexLoading } = useConvexAuth()
  
  const { isSignedIn, isLoaded: isClerkLoaded, user: clerkUser } = useUser()

  // Skip queries until authenticated with Convex
  const contacts = useQuery(api.contacts.listContacts, isConvexAuth ? {} : 'skip')
  const organizations = useQuery(api.organizations.listOrganizations, isConvexAuth ? {} : 'skip')
  const leadStats = useQuery(api.leads.getLeadStats, isConvexAuth ? {} : 'skip')
  const funnelData = useQuery(api.leads.getLeadsByStage, isConvexAuth ? { status: 'open' } : 'skip')

  // Still loading Clerk or Convex
  if (!isClerkLoaded || isConvexLoading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-4rem)]">
        <div className="animate-pulse text-muted-foreground">
          Loading...
        </div>
      </div>
    )
  }

  if (!isSignedIn) {
    return <RedirectToSignIn />
  }
  
  const user = clerkUser

  // Show skeleton while data is loading
  const isDataLoading = contacts === undefined || organizations === undefined

  if (isDataLoading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-muted rounded w-48" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-32 bg-muted rounded" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 lg:p-8">
      <div className="space-y-6">
        {/* Welcome Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Welcome back{user?.firstName ? `, ${user.firstName}` : ''}!
            </h1>
            <p className="text-muted-foreground">
              Here's an overview of your CRM activity
            </p>
          </div>
          <div className="flex gap-2">
            <Link to="/contacts/new">
              <Button variant="outline">
                <Plus className="mr-2 h-4 w-4" />
                Add Contact
              </Button>
            </Link>
            <Link to="/leads/new">
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                New Lead
              </Button>
            </Link>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Contacts
              </CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {contacts?.length ?? '—'}
              </div>
              <Link
                to="/contacts"
                className="text-xs text-primary hover:underline"
              >
                View all contacts →
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Organizations
              </CardTitle>
              <Building2 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {organizations?.length ?? '—'}
              </div>
              <Link
                to="/organizations"
                className="text-xs text-primary hover:underline"
              >
                View all organizations →
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Open Leads
              </CardTitle>
              <Target className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{leadStats?.open ?? '—'}</div>
              <Link
                to="/leads"
                className="text-xs text-primary hover:underline"
              >
                View all leads →
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Pipeline Value
              </CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                ${leadStats?.totalExpectedValue?.toLocaleString() ?? '—'}
              </div>
              <p className="text-xs text-muted-foreground">
                {leadStats?.conversionRate?.toFixed(1) ?? '—'}% conversion rate
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Funnel Overview */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Sales Funnel</CardTitle>
              <Link to="/funnel">
                <Button variant="ghost" size="sm">
                  View Board
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {funnelData?.stages && funnelData.stages.length > 0 ? (
                <div className="space-y-4">
                  {funnelData.stages.map((stage) => {
                    const leads = funnelData.leadsByStage[stage._id] || []
                    const total = leads.reduce(
                      (sum, l: any) => sum + (l.expectedValue || 0),
                      0
                    )
                    return (
                      <div key={stage._id} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div
                              className="w-3 h-3 rounded-full"
                              style={{ backgroundColor: stage.color }}
                            />
                            <span className="text-sm font-medium">
                              {stage.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary">{leads.length}</Badge>
                            {total > 0 && (
                              <span className="text-xs text-muted-foreground">
                                ${total.toLocaleString()}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              backgroundColor: stage.color,
                              width: `${Math.min(
                                (leads.length /
                                  Math.max(
                                    ...funnelData.stages.map(
                                      (s) =>
                                        (funnelData.leadsByStage[s._id] || [])
                                          .length || 1
                                    )
                                  )) *
                                  100,
                                100
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="py-8 text-center text-muted-foreground">
                  <Target className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No leads yet</p>
                  <Link to="/leads/new">
                    <Button variant="link" size="sm">
                      Create your first lead
                    </Button>
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent Contacts */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Recent Contacts</CardTitle>
              <Link to="/contacts">
                <Button variant="ghost" size="sm">
                  View All
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {contacts && contacts.length > 0 ? (
                <div className="space-y-3">
                  {contacts.slice(0, 5).map((contact) => (
                    <Link
                      key={contact._id}
                      to="/contacts/$id"
                      params={{ id: contact._id }}
                      className="block"
                    >
                      <div className="flex items-center justify-between p-2 rounded-lg hover:bg-accent transition-colors">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
                            <span className="text-xs font-medium text-primary">
                              {contact.firstName[0]}
                              {contact.lastName[0]}
                            </span>
                          </div>
                          <div>
                            <p className="text-sm font-medium">
                              {contact.firstName} {contact.lastName}
                            </p>
                            {contact.organizationName && (
                              <p className="text-xs text-muted-foreground">
                                {contact.organizationName}
                              </p>
                            )}
                          </div>
                        </div>
                        <Badge
                          variant={
                            contact.type === 'school' ? 'default' : 'secondary'
                          }
                        >
                          {contact.type}
                        </Badge>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-muted-foreground">
                  <Users className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No contacts yet</p>
                  <Link to="/contacts/new">
                    <Button variant="link" size="sm">
                      Add your first contact
                    </Button>
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Performance Summary */}
        {leadStats && (leadStats.won > 0 || leadStats.lost > 0) && (
          <Card>
            <CardHeader>
              <CardTitle>Performance Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="text-center p-4 rounded-lg bg-green-50 dark:bg-green-950">
                  <p className="text-3xl font-bold text-green-600">
                    {leadStats.won}
                  </p>
                  <p className="text-sm text-green-600/80">Deals Won</p>
                </div>
                <div className="text-center p-4 rounded-lg bg-red-50 dark:bg-red-950">
                  <p className="text-3xl font-bold text-red-600">
                    {leadStats.lost}
                  </p>
                  <p className="text-sm text-red-600/80">Deals Lost</p>
                </div>
                <div className="text-center p-4 rounded-lg bg-blue-50 dark:bg-blue-950">
                  <p className="text-3xl font-bold text-blue-600">
                    ${leadStats.totalWonValue.toLocaleString()}
                  </p>
                  <p className="text-sm text-blue-600/80">Revenue Won</p>
                </div>
                <div className="text-center p-4 rounded-lg bg-purple-50 dark:bg-purple-950">
                  <p className="text-3xl font-bold text-purple-600">
                    {leadStats.conversionRate.toFixed(1)}%
                  </p>
                  <p className="text-sm text-purple-600/80">Win Rate</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
