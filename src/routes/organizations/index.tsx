import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { useQuery } from 'convex/react'
import { Building2, Globe, Plus, Search, Users } from 'lucide-react'
import type { OrgContactType } from '@/lib/orgContactTypes'
import { api } from '~/convex/_generated/api'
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
import {
  
  ORG_CONTACT_TYPES,
  ORG_CONTACT_TYPE_LABELS,
  formatOrgContactType,
} from '@/lib/orgContactTypes'


export const Route = createFileRoute('/organizations/')({
  component: () => <OrganizationsPage />,
})

function OrganizationsPage() {
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | OrgContactType>('all')

  const organizations = useQuery(api.organizations.listOrganizations, {
    type: typeFilter === 'all' ? undefined : typeFilter,
    search: search || undefined,
  })

  return (
    <div className="p-6 lg:p-8">
      <div className="flex flex-col gap-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Organizations</h1>
            <p className="text-muted-foreground">
              Manage organizations
            </p>
          </div>
          <Link to="/organizations/new">
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Add Organization
            </Button>
          </Link>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search organizations..."
              className="pl-10"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            value={typeFilter}
            onValueChange={(v) => setTypeFilter(v as 'all' | OrgContactType)}
          >
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue placeholder="Filter by type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              {ORG_CONTACT_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {ORG_CONTACT_TYPE_LABELS[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Organization List */}
        {organizations === undefined ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(6)].map((_, i) => (
              <Card key={i} className="animate-pulse">
                <CardContent className="p-6">
                  <div className="h-6 bg-muted rounded w-3/4 mb-2" />
                  <div className="h-4 bg-muted rounded w-1/2 mb-4" />
                  <div className="h-4 bg-muted rounded w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : organizations.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <div className="rounded-full bg-muted p-3 mb-4">
                <Building2 className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="font-semibold mb-1">No organizations found</h3>
              <p className="text-sm text-muted-foreground mb-4">
                {search
                  ? 'Try adjusting your search'
                  : 'Get started by adding your first organization'}
              </p>
              {!search && (
                <Link to="/organizations/new">
                  <Button>
                    <Plus className="mr-2 h-4 w-4" />
                    Add Organization
                  </Button>
                </Link>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {organizations.map((org) => (
              <Link
                key={org._id}
                to="/organizations/$id"
                params={{ id: org._id }}
              >
                <Card className="hover:border-primary/50 transition-colors cursor-pointer h-full">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                          <Building2 className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <h3 className="font-semibold">{org.name}</h3>
                          {org.city && (
                            <p className="text-sm text-muted-foreground">
                              {org.city}
                              {org.state && `, ${org.state}`}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 mb-3">
                      <Badge variant="secondary">
                        {formatOrgContactType(org.type ?? '')}
                      </Badge>
                      <Badge
                        variant={
                          org.visibility === 'public' ? 'outline' : 'destructive'
                        }
                      >
                        {org.visibility}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        <span>{org.contactCount} contacts</span>
                      </div>
                      {org.website && (
                        <div className="flex items-center gap-1">
                          <Globe className="h-3.5 w-3.5" />
                          <span className="truncate max-w-[120px]">
                            {org.website.replace(/^https?:\/\//, '')}
                          </span>
                        </div>
                      )}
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
