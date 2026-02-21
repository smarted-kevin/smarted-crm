import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from 'convex/react'
import {
  ArrowLeft,
  Edit,
  Globe,
  MapPin,
  Package,
  Phone,
  Plus,
  Trash2,
  Users,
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

export const Route = createFileRoute('/organizations/$id')({
  component: () => <OrganizationDetailPage />,
})

function OrganizationDetailPage() {
  const { id } = Route.useParams()
  const navigate = useNavigate()
  const organization = useQuery(api.organizations.getOrganization, {
    organizationId: id as Id<'organizations'>,
  })
  const procurementProjects = useQuery(api.procurement.listProjects, {
    organizationId: id as Id<'organizations'>,
  })
  const deleteOrganization = useMutation(api.organizations.deleteOrganization)

  const handleDelete = async () => {
    await deleteOrganization({ organizationId: id as Id<'organizations'> })
    navigate({ to: '/organizations' })
  }

  if (organization === undefined) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-48" />
          <div className="h-64 bg-muted rounded" />
        </div>
      </div>
    )
  }

  if (organization === null) {
    return (
      <div className="p-6 lg:p-8">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <h3 className="font-semibold mb-1">Organization not found</h3>
            <p className="text-sm text-muted-foreground mb-4">
              This organization may have been deleted or you don't have access to
              it.
            </p>
            <Link to="/organizations">
              <Button>Back to Organizations</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  const fullAddress = [
    organization.address,
    organization.city,
    organization.state,
    organization.zipCode,
    organization.country,
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <div className="p-6 lg:p-8 max-w-4xl mx-auto">
      <div className="mb-6">
        <Link
          to="/organizations"
          className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Organizations
        </Link>
      </div>

      <div className="space-y-6">
        {/* Header Card */}
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-2xl font-bold">{organization.name}</h1>
                  <Badge
                    variant={
                      organization.type === 'school' ? 'default' : 'secondary'
                    }
                  >
                    {organization.type}
                  </Badge>
                  <Badge
                    variant={
                      organization.visibility === 'public'
                        ? 'outline'
                        : 'destructive'
                    }
                  >
                    {organization.visibility}
                  </Badge>
                </div>
                {organization.city && (
                  <p className="text-muted-foreground">
                    {organization.city}
                    {organization.state && `, ${organization.state}`}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                {organization.visibility === 'private' && (
                  <ShareDialog
                    entityType="organization"
                    entityId={organization._id}
                    entityName={organization.name}
                  />
                )}
                <Link to="/organizations/$id/edit" params={{ id }}>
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
                      <AlertDialogTitle>Delete Organization</AlertDialogTitle>
                      <AlertDialogDescription>
                        Are you sure you want to delete {organization.name}? This
                        action cannot be undone. Associated contacts will have
                        their organization removed.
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
          {/* Organization Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Organization Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {organization.website && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">
                    Website
                  </h4>
                  <div className="flex items-center gap-2 text-sm">
                    <Globe className="h-4 w-4 text-muted-foreground" />
                    <a
                      href={organization.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline text-primary"
                    >
                      {organization.website}
                    </a>
                  </div>
                </div>
              )}

              {organization.phone && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">
                    Phone
                  </h4>
                  <div className="flex items-center gap-2 text-sm">
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    <a
                      href={`tel:${organization.phone}`}
                      className="hover:underline"
                    >
                      {organization.phone}
                    </a>
                  </div>
                </div>
              )}

              {fullAddress && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">
                    Address
                  </h4>
                  <div className="flex items-start gap-2 text-sm">
                    <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                    <span>{fullAddress}</span>
                  </div>
                </div>
              )}

              {organization.notes && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">
                    Notes
                  </h4>
                  <p className="text-sm whitespace-pre-wrap">
                    {organization.notes}
                  </p>
                </div>
              )}

              <Separator />

              <div className="text-xs text-muted-foreground">
                <p>
                  Created:{' '}
                  {new Date(organization._creationTime).toLocaleDateString()}
                </p>
                {organization.owner && (
                  <p>
                    Owner: {organization.owner.firstName}{' '}
                    {organization.owner.lastName}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Contacts */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-lg">Contacts</CardTitle>
              <Link
                to="/contacts/new"
                search={{ organizationId: organization._id }}
              >
                <Button size="sm">
                  <Plus className="mr-2 h-4 w-4" />
                  Add Contact
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {organization.contacts && organization.contacts.length > 0 ? (
                <div className="space-y-3">
                  {organization.contacts.map((contact) => (
                    <Link
                      key={contact._id}
                      to="/contacts/$id"
                      params={{ id: contact._id }}
                      className="block"
                    >
                      <div className="flex items-center justify-between p-3 rounded-lg border hover:border-primary/50 transition-colors">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
                            <span className="text-xs font-medium text-primary">
                              {contact.firstName[0]}
                              {contact.lastName[0]}
                            </span>
                          </div>
                          <div>
                            <p className="font-medium text-sm">
                              {contact.firstName} {contact.lastName}
                            </p>
                            {contact.role && (
                              <p className="text-xs text-muted-foreground">
                                {contact.role}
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
                <div className="text-center py-6 text-muted-foreground">
                  <Users className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No contacts yet</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Procurement Projects */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg">Procurement Projects</CardTitle>
            <Link to="/procurement">
              <Button size="sm" variant="outline">
                View All
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {procurementProjects === undefined ? (
              <div className="text-center py-6 text-muted-foreground">
                Loading...
              </div>
            ) : procurementProjects.length === 0 ? (
              <div className="text-center py-6 text-muted-foreground">
                <Package className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm mb-4">No procurement projects yet</p>
                <Link to="/procurement/new">
                  <Button size="sm">
                    <Plus className="mr-2 h-4 w-4" />
                    Create Project
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {procurementProjects.slice(0, 5).map((project) => (
                  <Link
                    key={project._id}
                    to="/procurement/$projectId"
                    params={{ projectId: project._id }}
                    className="block"
                  >
                    <div className="flex items-center justify-between p-3 rounded-lg border hover:border-primary/50 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                          <Package className="h-4 w-4 text-primary" />
                        </div>
                        <div>
                          <p className="font-medium text-sm">{project.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {project.productCount} products
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant={
                          project.status === 'active'
                            ? 'default'
                            : project.status === 'completed'
                              ? 'secondary'
                              : project.status === 'cancelled'
                                ? 'destructive'
                                : 'outline'
                        }
                      >
                        {project.status}
                      </Badge>
                    </div>
                  </Link>
                ))}
                {procurementProjects.length > 5 && (
                  <div className="text-center pt-2">
                    <Link to="/procurement">
                      <Button variant="ghost" size="sm">
                        View all {procurementProjects.length} projects
                      </Button>
                    </Link>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
