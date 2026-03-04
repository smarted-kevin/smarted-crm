import { Link, Outlet, createFileRoute, useMatchRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from 'convex/react'
import {
  ArrowLeft,
  Building2,
  Edit,
  Mail,
  Phone,
  Plus,
  Target,
  Trash2,
} from 'lucide-react'
import type { Id } from '~/convex/_generated/dataModel'
import { api } from '~/convex/_generated/api'

import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

import { ShareDialog } from '@/components/ShareDialog'
import { formatOrgContactType } from '@/lib/orgContactTypes'
  
export const Route = createFileRoute('/contacts/$id')({
  component: () => <ContactDetailPage />,
})

function ContactDetailPage() {
  const { id } = Route.useParams()
  const navigate = useNavigate()
  const matchRoute = useMatchRoute()
  const isEditRoute = matchRoute({ to: '/contacts/$id/edit' })
  const contact = useQuery(api.contacts.getContact, {
    contactId: id as Id<'contacts'>,
  })
  const deleteContact = useMutation(api.contacts.deleteContact)

  const handleDelete = async () => {
    await deleteContact({ contactId: id as Id<'contacts'> })
    navigate({ to: '/contacts' })
  }

  if (contact === undefined) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-48" />
          <div className="h-64 bg-muted rounded" />
        </div>
      </div>
    )
  }

  if (contact === null) {
    return (
      <div className="p-6 lg:p-8">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <h3 className="font-semibold mb-1">Contact not found</h3>
            <p className="text-sm text-muted-foreground mb-4">
              This contact may have been deleted or you don't have access to it.
            </p>
            <Link to="/contacts">
              <Button>Back to Contacts</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (isEditRoute) {
    return <Outlet />
  }

  return (
    <div className="p-6 lg:p-8 max-w-4xl mx-auto">
      <div className="mb-6">
        <Link
          to="/contacts"
          className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Contacts
        </Link>
      </div>

      <div className="space-y-6">
        {/* Header Card */}
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-2xl font-bold">
                    {contact.firstName} {contact.lastName}
                  </h1>
                  <Badge variant="secondary">
                    {formatOrgContactType(contact.type)}
                  </Badge>
                  <Badge
                    variant={
                      contact.visibility === 'public' ? 'outline' : 'destructive'
                    }
                  >
                    {contact.visibility}
                  </Badge>
                </div>
                {contact.role && (
                  <p className="text-muted-foreground">{contact.role}</p>
                )}
              </div>
              <div className="flex gap-2">
                {contact.visibility === 'private' && (
                  <ShareDialog
                    entityType="contact"
                    entityId={contact._id}
                    entityName={`${contact.firstName} ${contact.lastName}`}
                  />
                )}
                <Link to="/contacts/$id/edit" params={{ id }}>
                  <Button variant="outline" size="sm">
                    <Edit className="mr-2 h-4 w-4" />
                    Edit
                  </Button>
                </Link>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" size="sm">
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete Contact</AlertDialogTitle>
                      <AlertDialogDescription>
                        Are you sure you want to delete {contact.firstName}{' '}
                        {contact.lastName}? This action cannot be undone and will
                        also delete all associated leads.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={handleDelete}>
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Contact Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Contact Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {contact.emails.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">
                    Email Addresses
                  </h4>
                  <div className="space-y-2">
                    {contact.emails.map((email) => (
                      <div
                        key={email._id}
                        className="flex items-center gap-2 text-sm"
                      >
                        <Mail className="h-4 w-4 text-muted-foreground" />
                        <a
                          href={`mailto:${email.email}`}
                          className="hover:underline"
                        >
                          {email.email}
                        </a>
                        {email.label && (
                          <Badge variant="outline" className="text-xs">
                            {email.label}
                          </Badge>
                        )}
                        {email.isPrimary && (
                          <Badge className="text-xs">Primary</Badge>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {contact.phone && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">
                    Phone
                  </h4>
                  <div className="flex items-center gap-2 text-sm">
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    <a href={`tel:${contact.phone}`} className="hover:underline">
                      {contact.phone}
                    </a>
                  </div>
                </div>
              )}

              {contact.organization && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">
                    Organization
                  </h4>
                  <Link
                    to="/organizations/$id"
                    params={{ id: contact.organization._id }}
                    className="flex items-center gap-2 text-sm hover:underline"
                  >
                    <Building2 className="h-4 w-4 text-muted-foreground" />
                    {contact.organization.name}
                  </Link>
                </div>
              )}

              {contact.notes && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">
                    Notes
                  </h4>
                  <p className="text-sm whitespace-pre-wrap">{contact.notes}</p>
                </div>
              )}

              <Separator />

              <div className="text-xs text-muted-foreground">
                <p>
                  Created:{' '}
                  {new Date(contact._creationTime).toLocaleDateString()}
                </p>
                {contact.owner && (
                  <p>
                    Owner: {contact.owner.firstName} {contact.owner.lastName}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Leads */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-lg">Leads</CardTitle>
              <Link to="/leads/new" search={{ contactId: contact._id }}>
                <Button size="sm">
                  <Plus className="mr-2 h-4 w-4" />
                  New Lead
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {contact.leads.length > 0 ? (
                <div className="space-y-3">
                  {contact.leads.map((lead) => (
                    <Link
                      key={lead._id}
                      to="/leads/$id"
                      params={{ id: lead._id }}
                      className="block"
                    >
                      <div className="flex items-center justify-between p-3 rounded-lg border hover:border-primary/50 transition-colors">
                        <div className="flex items-center gap-3">
                          <Target className="h-4 w-4 text-muted-foreground" />
                          <div>
                            <p className="font-medium text-sm">{lead.title}</p>
                            {lead.expectedValue && (
                              <p className="text-xs text-muted-foreground">
                                ${lead.expectedValue.toLocaleString()}
                              </p>
                            )}
                          </div>
                        </div>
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
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 text-muted-foreground">
                  <Target className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No leads yet</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
