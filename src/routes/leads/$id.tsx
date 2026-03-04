import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from 'convex/react'
import {
  ArrowLeft,
  Building2,
  Calendar,
  DollarSign,
  Edit,
  RotateCcw,
  Trash2,
  Trophy,
  User,
  XCircle,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatOrgContactType } from '@/lib/orgContactTypes'

export const Route = createFileRoute('/leads/$id')({
  component: () => <LeadDetailPage />,
})

function LeadDetailPage() {
  const { id } = Route.useParams()
  const navigate = useNavigate()

  const lead = useQuery(api.leads.getLead, { leadId: id as Id<'leads'> })
  const stages = useQuery(api.funnel.getStages)

  const deleteLead = useMutation(api.leads.deleteLead)
  const markWon = useMutation(api.leads.markLeadWon)
  const markLost = useMutation(api.leads.markLeadLost)
  const reopenLead = useMutation(api.leads.reopenLead)
  const moveToStage = useMutation(api.leads.moveLeadToStage)

  const handleDelete = async () => {
    await deleteLead({ leadId: id as Id<'leads'> })
    navigate({ to: '/leads' })
  }

  const handleMoveToStage = async (stageId: string) => {
    await moveToStage({
      leadId: id as Id<'leads'>,
      stageId: stageId as Id<'funnelStages'>,
    })
  }

  if (lead === undefined) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-48" />
          <div className="h-64 bg-muted rounded" />
        </div>
      </div>
    )
  }

  if (lead === null) {
    return (
      <div className="p-6 lg:p-8">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <h3 className="font-semibold mb-1">Lead not found</h3>
            <p className="text-sm text-muted-foreground mb-4">
              This lead may have been deleted.
            </p>
            <Link to="/leads">
              <Button>Back to Leads</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="p-6 lg:p-8 max-w-4xl mx-auto">
      <div className="mb-6">
        <Link
          to="/leads"
          className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Leads
        </Link>
      </div>

      <div className="space-y-6">
        {/* Header Card */}
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-2xl font-bold">{lead.title}</h1>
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
                {lead.contact && (
                  <p className="text-muted-foreground">
                    {lead.contact.firstName} {lead.contact.lastName}
                    {lead.organization && ` at ${lead.organization.name}`}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {lead.status === 'open' ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => markWon({ leadId: id as Id<'leads'> })}
                    >
                      <Trophy className="mr-2 h-4 w-4 text-green-600" />
                      Won
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => markLost({ leadId: id as Id<'leads'> })}
                    >
                      <XCircle className="mr-2 h-4 w-4 text-red-600" />
                      Lost
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => reopenLead({ leadId: id as Id<'leads'> })}
                  >
                    <RotateCcw className="mr-2 h-4 w-4" />
                    Reopen
                  </Button>
                )}
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" size="sm">
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete Lead</AlertDialogTitle>
                      <AlertDialogDescription>
                        Are you sure you want to delete this lead? This action
                        cannot be undone.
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
          {/* Lead Details */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Lead Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Stage Selector */}
              <div>
                <h4 className="text-sm font-medium text-muted-foreground mb-2">
                  Current Stage
                </h4>
                {lead.status === 'open' ? (
                  <Select
                    value={lead.stageId}
                    onValueChange={handleMoveToStage}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {stages?.map((stage) => (
                        <SelectItem key={stage._id} value={stage._id}>
                          <div className="flex items-center gap-2">
                            <div
                              className="w-3 h-3 rounded-full"
                              style={{ backgroundColor: stage.color }}
                            />
                            {stage.name}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="flex items-center gap-2">
                    {lead.stage && (
                      <>
                        <div
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: lead.stage.color }}
                        />
                        <span>{lead.stage.name}</span>
                      </>
                    )}
                  </div>
                )}
              </div>

              {lead.expectedValue !== undefined && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">
                    Expected Value
                  </h4>
                  <div className="flex items-center gap-2 text-lg font-semibold">
                    <DollarSign className="h-5 w-5 text-green-600" />$
                    {lead.expectedValue.toLocaleString()}
                  </div>
                </div>
              )}

              {lead.probability !== undefined && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">
                    Probability
                  </h4>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${lead.probability}%` }}
                      />
                    </div>
                    <span className="text-sm font-medium">
                      {lead.probability}%
                    </span>
                  </div>
                </div>
              )}

              {lead.expectedCloseDate && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">
                    Expected Close Date
                  </h4>
                  <div className="flex items-center gap-2 text-sm">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    {new Date(lead.expectedCloseDate).toLocaleDateString()}
                  </div>
                </div>
              )}

              {lead.notes && (
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">
                    Notes
                  </h4>
                  <p className="text-sm whitespace-pre-wrap">{lead.notes}</p>
                </div>
              )}

              <Separator />

              <div className="text-xs text-muted-foreground">
                <p>
                  Created: {new Date(lead._creationTime).toLocaleDateString()}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Contact Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Contact Information</CardTitle>
            </CardHeader>
            <CardContent>
              {lead.contact ? (
                <div className="space-y-4">
                  <Link
                    to="/contacts/$id"
                    params={{ id: lead.contact._id }}
                    className="block p-4 rounded-lg border hover:border-primary/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                        <User className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium">
                          {lead.contact.firstName} {lead.contact.lastName}
                        </p>
                        {lead.contact.role && (
                          <p className="text-sm text-muted-foreground">
                            {lead.contact.role}
                          </p>
                        )}
                      </div>
                      <Badge variant="outline" className="ml-auto">
                        {formatOrgContactType(lead.contact.type ?? '')}
                      </Badge>
                    </div>

                    {lead.contact.emails.length > 0 && (
                      <p className="text-sm text-muted-foreground mt-3">
                        {lead.contact.emails.find((e: any) => e.isPrimary)?.email ||
                          lead.contact.emails[0]?.email}
                      </p>
                    )}
                  </Link>

                  {lead.organization && (
                    <Link
                      to="/organizations/$id"
                      params={{ id: lead.organization._id }}
                      className="block p-4 rounded-lg border hover:border-primary/50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                          <Building2 className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <p className="font-medium">{lead.organization.name}</p>
                          {lead.organization.city && (
                            <p className="text-sm text-muted-foreground">
                              {lead.organization.city}
                              {lead.organization.state &&
                                `, ${lead.organization.state}`}
                            </p>
                          )}
                        </div>
                        <Badge variant="outline" className="ml-auto">
                          {formatOrgContactType(lead.organization.type ?? '')}
                        </Badge>
                      </div>
                    </Link>
                  )}
                </div>
              ) : (
                <div className="text-center py-6 text-muted-foreground">
                  <User className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">Contact not found</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
