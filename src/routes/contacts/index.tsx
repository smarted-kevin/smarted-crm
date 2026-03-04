import { useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery } from 'convex/react'
import {
  Building2,
  LayoutGrid,
  Mail,
  Phone,
  Plus,
  Search,
  Table as TableIcon,
  Upload,
} from 'lucide-react'
import type { Id } from '~/convex/_generated/dataModel'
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  ORG_CONTACT_TYPES,
  ORG_CONTACT_TYPE_LABELS,
  formatOrgContactType,
} from '@/lib/orgContactTypes'
import { ContactsCSVImportDialog } from '@/components/ContactsCSVImportDialog'

export const Route = createFileRoute('/contacts/')({
  component: () => <ContactsPage />,
})

function ContactsPage() {
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | OrgContactType>('all')
  const [organizationFilter, setOrganizationFilter] = useState<string>('all')
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards')
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false)

  const contacts = useQuery(api.contacts.listContacts, {
    type: typeFilter === 'all' ? undefined : typeFilter,
    search: search || undefined,
    organizationId: organizationFilter === 'all' ? undefined : organizationFilter as Id<'organizations'>,
  })
  const organizations = useQuery(api.organizations.listOrganizations, {})
  const navigate = useNavigate()

  return (
    <div className="p-6 lg:p-8">
      <div className="flex flex-col gap-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Contacts</h1>
            <p className="text-muted-foreground">
              Manage your contacts
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setIsImportDialogOpen(true)}
            >
              <Upload className="mr-2 h-4 w-4" />
              Import CSV
            </Button>
            <Link to="/contacts/new">
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Add Contact
              </Button>
            </Link>
          </div>
        </div>

        <ContactsCSVImportDialog
          open={isImportDialogOpen}
          onOpenChange={setIsImportDialogOpen}
        />

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4 sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search contacts..."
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
          <Select
            value={organizationFilter}
            onValueChange={setOrganizationFilter}
          >
            <SelectTrigger className="w-full sm:w-[200px]">
              <SelectValue placeholder="Filter by organization" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Organizations</SelectItem>
              {organizations?.map((org) => (
                <SelectItem key={org._id} value={org._id}>
                  {org.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-1 border rounded-md p-1">
            <Button
              variant={viewMode === 'cards' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('cards')}
              aria-label="Card view"
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
            <Button
              variant={viewMode === 'table' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('table')}
              aria-label="Table view"
            >
              <TableIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Contact List */}
        {contacts === undefined ? (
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
        ) : contacts.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <div className="rounded-full bg-muted p-3 mb-4">
                <Users className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="font-semibold mb-1">No contacts found</h3>
              <p className="text-sm text-muted-foreground mb-4">
                {search ||
                organizationFilter !== 'all' ||
                typeFilter !== 'all'
                  ? 'Try adjusting your search or filters'
                  : 'Get started by adding your first contact'}
              </p>
              {!search && (
                <Link to="/contacts/new">
                  <Button>
                    <Plus className="mr-2 h-4 w-4" />
                    Add Contact
                  </Button>
                </Link>
              )}
            </CardContent>
          </Card>
        ) : viewMode === 'table' ? (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Organization</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Visibility</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contacts.map((contact) => (
                  <TableRow
                    key={contact._id}
                    className="cursor-pointer"
                    onClick={() => navigate({ to: '/contacts/$id', params: { id: contact._id } })}
                  >
                    <TableCell className="font-medium">
                      {contact.firstName} {contact.lastName}
                    </TableCell>
                    <TableCell>{contact.role ?? '—'}</TableCell>
                    <TableCell>
                      {contact.organizationName ?? '—'}
                    </TableCell>
                    <TableCell>
                      {contact.primaryEmail}
                    </TableCell>
                    <TableCell>{contact.phone ?? '—'}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          'secondary'
                        }
                      >
                        {formatOrgContactType(contact.type ?? '')}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          contact.visibility === 'public'
                            ? 'outline'
                            : 'destructive'
                        }
                      >
                        {contact.visibility}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {contacts.map((contact) => (
              <Link
                key={contact._id}
                to="/contacts/$id"
                params={{ id: contact._id }}
              >
                <Card className="hover:border-primary/50 transition-colors cursor-pointer h-full">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h3 className="font-semibold">
                          {contact.firstName} {contact.lastName}
                        </h3>
                        {contact.role && (
                          <p className="text-sm text-muted-foreground">
                            {contact.role}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <Badge
                          variant={
                            'secondary'
                          }
                        >
                          {formatOrgContactType(contact.type ?? '')}
                        </Badge>
                        <Badge
                          variant={
                            contact.visibility === 'public'
                              ? 'outline'
                              : 'destructive'
                          }
                        >
                          {contact.visibility}
                        </Badge>
                      </div>
                    </div>

                    <div className="space-y-2 text-sm">
                      {contact.primaryEmail && (
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <Mail className="h-3.5 w-3.5" />
                          <span className="truncate">{contact.primaryEmail}</span>
                        </div>
                      )}
                      {contact.organizationName && (
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <Building2 className="h-3.5 w-3.5" />
                          <span className="truncate">
                            {contact.organizationName}
                          </span>
                        </div>
                      )}
                      {contact.phone && (
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <Phone className="h-3.5 w-3.5" />
                          <span>{contact.phone}</span>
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

function Users(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  )
}
