import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from 'convex/react'
import { api } from '~/convex/_generated/api'
import { Plus, Search, Target, DollarSign, Calendar, Building2 } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export const Route = createFileRoute('/leads/')({
  component: () => <LeadsPage />,
})

function LeadsPage() {
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'open' | 'won' | 'lost'
  >('open')

  const leads = useQuery(api.leads.listLeads, {
    status: statusFilter === 'all' ? undefined : statusFilter,
  })

  const stats = useQuery(api.leads.getLeadStats)

  return (
    <div className="p-6 lg:p-8">
      <div className="flex flex-col gap-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Leads</h1>
            <p className="text-muted-foreground">
              Track and manage your sales opportunities
            </p>
          </div>
          <div className="flex gap-2">
            <Link to="/funnel">
              <Button variant="outline">
                <Target className="mr-2 h-4 w-4" />
                View Funnel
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

        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-sm text-muted-foreground">Open Leads</div>
                <div className="text-2xl font-bold">{stats.open}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-sm text-muted-foreground">Won</div>
                <div className="text-2xl font-bold text-green-600">
                  {stats.won}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-sm text-muted-foreground">Pipeline Value</div>
                <div className="text-2xl font-bold">
                  ${stats.totalExpectedValue.toLocaleString()}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-sm text-muted-foreground">
                  Conversion Rate
                </div>
                <div className="text-2xl font-bold">
                  {stats.conversionRate.toFixed(1)}%
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4">
          <Select
            value={statusFilter}
            onValueChange={(v) =>
              setStatusFilter(v as 'all' | 'open' | 'won' | 'lost')
            }
          >
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="won">Won</SelectItem>
              <SelectItem value="lost">Lost</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Lead List */}
        {leads === undefined ? (
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <Card key={i} className="animate-pulse">
                <CardContent className="p-6">
                  <div className="h-6 bg-muted rounded w-3/4 mb-2" />
                  <div className="h-4 bg-muted rounded w-1/2" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : leads.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <div className="rounded-full bg-muted p-3 mb-4">
                <Target className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="font-semibold mb-1">No leads found</h3>
              <p className="text-sm text-muted-foreground mb-4">
                Get started by creating your first lead
              </p>
              <Link to="/leads/new">
                <Button>
                  <Plus className="mr-2 h-4 w-4" />
                  New Lead
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {leads.map((lead) => (
              <Link
                key={lead._id}
                to="/leads/$id"
                params={{ id: lead._id }}
              >
                <Card className="hover:border-primary/50 transition-colors cursor-pointer">
                  <CardContent className="p-6">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="font-semibold">{lead.title}</h3>
                          <Badge
                            variant={
                              lead.status === 'won'
                                ? 'default'
                                : lead.status === 'lost'
                                  ? 'destructive'
                                  : 'secondary'
                            }
                          >
                            {lead.status}
                          </Badge>
                          {lead.stage && (
                            <Badge
                              variant="outline"
                              style={{ borderColor: lead.stage.color }}
                            >
                              {lead.stage.name}
                            </Badge>
                          )}
                        </div>

                        {lead.contact && (
                          <p className="text-sm text-muted-foreground mb-2">
                            {lead.contact.firstName} {lead.contact.lastName}
                            {lead.organization && (
                              <span className="ml-2">
                                <Building2 className="inline h-3 w-3 mr-1" />
                                {lead.organization.name}
                              </span>
                            )}
                          </p>
                        )}

                        <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                          {lead.expectedValue && (
                            <div className="flex items-center gap-1">
                              <DollarSign className="h-3.5 w-3.5" />
                              ${lead.expectedValue.toLocaleString()}
                            </div>
                          )}
                          {lead.probability !== undefined && (
                            <div className="flex items-center gap-1">
                              {lead.probability}% probability
                            </div>
                          )}
                          {lead.expectedCloseDate && (
                            <div className="flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              {new Date(
                                lead.expectedCloseDate
                              ).toLocaleDateString()}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
