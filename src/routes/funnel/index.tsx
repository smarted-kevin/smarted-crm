import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useMutation } from 'convex/react'
import { api } from '~/convex/_generated/api'
import { Id } from '~/convex/_generated/dataModel'
import { Plus, Settings, DollarSign, GripVertical } from 'lucide-react'
import { useState, useRef } from 'react'

import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export const Route = createFileRoute('/funnel/')({
  component: () => <FunnelPage />,
})

function FunnelPage() {
  const [statusFilter, setStatusFilter] = useState<'open' | 'won' | 'lost'>(
    'open'
  )
  const [draggingLeadId, setDraggingLeadId] = useState<string | null>(null)

  const data = useQuery(api.leads.getLeadsByStage, { status: statusFilter })
  const moveToStage = useMutation(api.leads.moveLeadToStage)

  const handleDragStart = (e: React.DragEvent, leadId: string) => {
    e.dataTransfer.setData('text/plain', leadId)
    setDraggingLeadId(leadId)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
  }

  const handleDrop = async (e: React.DragEvent, stageId: string) => {
    e.preventDefault()
    const leadId = e.dataTransfer.getData('text/plain')
    setDraggingLeadId(null)

    if (leadId) {
      await moveToStage({
        leadId: leadId as Id<'leads'>,
        stageId: stageId as Id<'funnelStages'>,
      })
    }
  }

  const handleDragEnd = () => {
    setDraggingLeadId(null)
  }

  if (!data) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-48" />
          <div className="flex gap-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-96 w-72 bg-muted rounded" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  const { stages, leadsByStage } = data

  // Calculate totals per stage
  const stageTotals = stages.map((stage) => {
    const leads = leadsByStage[stage._id] || []
    const total = leads.reduce(
      (sum, lead) => sum + (lead.expectedValue || 0),
      0
    )
    return { stageId: stage._id, count: leads.length, total }
  })

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col">
      {/* Header */}
      <div className="p-6 lg:p-8 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sales Funnel</h1>
          <p className="text-muted-foreground">
            Drag leads between stages to update their progress
          </p>
        </div>
        <div className="flex gap-2">
          <Select
            value={statusFilter}
            onValueChange={(v) =>
              setStatusFilter(v as 'open' | 'won' | 'lost')
            }
          >
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="open">Open Leads</SelectItem>
              <SelectItem value="won">Won Leads</SelectItem>
              <SelectItem value="lost">Lost Leads</SelectItem>
            </SelectContent>
          </Select>
          <Link to="/settings">
            <Button variant="outline" size="icon">
              <Settings className="h-4 w-4" />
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

      {/* Kanban Board */}
      <div className="flex-1 px-6 lg:px-8 pb-6 overflow-hidden">
        <ScrollArea className="h-full">
          <div className="flex gap-4 pb-4" style={{ minWidth: 'max-content' }}>
            {stages.map((stage) => {
              const leads = leadsByStage[stage._id] || []
              const stageTotal = stageTotals.find(
                (s) => s.stageId === stage._id
              )

              return (
                <div
                  key={stage._id}
                  className="w-80 flex-shrink-0"
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, stage._id)}
                >
                  <Card className="h-full flex flex-col">
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: stage.color }}
                          />
                          <CardTitle className="text-base">
                            {stage.name}
                          </CardTitle>
                          <Badge variant="secondary" className="ml-1">
                            {leads.length}
                          </Badge>
                        </div>
                      </div>
                      {stageTotal && stageTotal.total > 0 && (
                        <p className="text-sm text-muted-foreground mt-1">
                          ${stageTotal.total.toLocaleString()} total
                        </p>
                      )}
                    </CardHeader>
                    <CardContent className="flex-1 overflow-auto pt-0">
                      <div className="space-y-3">
                        {leads.map((lead: any) => (
                          <Link
                            key={lead._id}
                            to="/leads/$id"
                            params={{ id: lead._id }}
                            draggable={statusFilter === 'open'}
                            onDragStart={(e) => handleDragStart(e, lead._id)}
                            onDragEnd={handleDragEnd}
                            className={`block ${draggingLeadId === lead._id ? 'opacity-50' : ''}`}
                          >
                            <div className="p-3 rounded-lg border bg-card hover:border-primary/50 transition-colors cursor-grab active:cursor-grabbing">
                              <div className="flex items-start gap-2">
                                {statusFilter === 'open' && (
                                  <GripVertical className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                                )}
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium text-sm truncate">
                                    {lead.title}
                                  </p>
                                  {lead.contact && (
                                    <p className="text-xs text-muted-foreground truncate">
                                      {lead.contact.firstName}{' '}
                                      {lead.contact.lastName}
                                      {lead.organization &&
                                        ` - ${lead.organization.name}`}
                                    </p>
                                  )}
                                  {lead.expectedValue && (
                                    <div className="flex items-center gap-1 mt-2 text-xs text-muted-foreground">
                                      <DollarSign className="h-3 w-3" />$
                                      {lead.expectedValue.toLocaleString()}
                                      {lead.probability !== undefined && (
                                        <span className="ml-2">
                                          {lead.probability}%
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          </Link>
                        ))}

                        {leads.length === 0 && (
                          <div className="py-8 text-center text-sm text-muted-foreground">
                            <p>No leads in this stage</p>
                            <p className="text-xs mt-1">
                              Drag leads here to move them
                            </p>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )
            })}
          </div>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      </div>
    </div>
  )
}
