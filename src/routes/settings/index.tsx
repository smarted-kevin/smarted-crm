import { Link, createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery } from 'convex/react'
import type { Id } from '~/convex/_generated/dataModel'
import { api } from '~/convex/_generated/api'
import { Plus, Trash2, GripVertical, RotateCcw, ArrowRight, DollarSign } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { useCurrentUser } from '@/hooks/useCurrentUser'

export const Route = createFileRoute('/settings/')({
  component: () => <SettingsPage />,
})

const PRESET_COLORS = [
  '#6366f1', // Indigo
  '#8b5cf6', // Purple
  '#d946ef', // Fuchsia
  '#ec4899', // Pink
  '#f43f5e', // Rose
  '#ef4444', // Red
  '#f97316', // Orange
  '#eab308', // Yellow
  '#22c55e', // Green
  '#14b8a6', // Teal
  '#0ea5e9', // Sky
  '#3b82f6', // Blue
]

function SettingsPage() {
  const { user } = useCurrentUser()
  const stages = useQuery(api.funnel.getStages)
  const createStage = useMutation(api.funnel.createStage)
  const updateStage = useMutation(api.funnel.updateStage)
  const deleteStage = useMutation(api.funnel.deleteStage)
  const reorderStages = useMutation(api.funnel.reorderStages)
  const resetToDefault = useMutation(api.funnel.resetToDefaultStages)

  const [newStageName, setNewStageName] = useState('')
  const [newStageColor, setNewStageColor] = useState(PRESET_COLORS[0])
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [editingStage, setEditingStage] = useState<{
    id: string
    name: string
    color: string
  } | null>(null)
  const [draggedStageId, setDraggedStageId] = useState<string | null>(null)

  const handleAddStage = async () => {
    if (!newStageName.trim()) return
    await createStage({ name: newStageName.trim(), color: newStageColor })
    setNewStageName('')
    setNewStageColor(PRESET_COLORS[0])
    setIsAddDialogOpen(false)
  }

  const handleUpdateStage = async () => {
    if (!editingStage || !editingStage.name.trim()) return
    await updateStage({
      stageId: editingStage.id as Id<'funnelStages'>,
      name: editingStage.name.trim(),
      color: editingStage.color,
    })
    setEditingStage(null)
  }

  const handleDeleteStage = async (stageId: string) => {
    try {
      await deleteStage({ stageId: stageId as Id<'funnelStages'> })
    } catch (error: any) {
      alert(error.message || 'Failed to delete stage')
    }
  }

  const handleDragStart = (e: React.DragEvent, stageId: string) => {
    e.dataTransfer.setData('text/plain', stageId)
    setDraggedStageId(stageId)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
  }

  const handleDrop = async (e: React.DragEvent, targetStageId: string) => {
    e.preventDefault()
    const draggedId = e.dataTransfer.getData('text/plain')
    setDraggedStageId(null)

    if (!stages || draggedId === targetStageId) return

    const draggedIndex = stages.findIndex((s) => s._id === draggedId)
    const targetIndex = stages.findIndex((s) => s._id === targetStageId)

    if (draggedIndex === -1 || targetIndex === -1) return

    const newOrder = [...stages]
    const [removed] = newOrder.splice(draggedIndex, 1)
    newOrder.splice(targetIndex, 0, removed)

    await reorderStages({ stageIds: newOrder.map((s) => s._id) })
  }

  const handleResetToDefault = async () => {
    try {
      await resetToDefault({})
    } catch (error: any) {
      alert(error.message || 'Failed to reset stages')
    }
  }

  return (
    <div className="p-6 lg:p-8 max-w-4xl mx-auto">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-muted-foreground">
            Customize your CRM settings and funnel stages
          </p>
        </div>

        {/* User Info */}
        {user && (
          <Card>
            <CardHeader>
              <CardTitle>Account</CardTitle>
              <CardDescription>Your account information</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground text-xs">Name</Label>
                  <p className="font-medium">
                    {user.firstName} {user.lastName}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground text-xs">Email</Label>
                  <p className="font-medium">{user.email}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground text-xs">Role</Label>
                  <p className="font-medium capitalize">{user.role}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Exchange Rates */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Exchange Rates</CardTitle>
              <CardDescription>
                Manage currency exchange rates for procurement projects
              </CardDescription>
            </div>
            <Link to="/settings/exchange-rates">
              <Button variant="outline" size="sm">
                Manage Rates
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <DollarSign className="h-4 w-4" />
              <span>
                Configure exchange rates to convert costs from various currencies
                to Japanese Yen (JPY)
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Funnel Stages */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Funnel Stages</CardTitle>
              <CardDescription>
                Customize your sales funnel stages. Drag to reorder.
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm">
                    <RotateCcw className="mr-2 h-4 w-4" />
                    Reset
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Reset to Default Stages</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will delete all your custom stages and restore the
                      default stages. This can only be done if you have no leads.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleResetToDefault}>
                      Reset
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="mr-2 h-4 w-4" />
                    Add Stage
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add New Stage</DialogTitle>
                    <DialogDescription>
                      Create a new stage for your sales funnel.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="name">Stage Name</Label>
                      <Input
                        id="name"
                        value={newStageName}
                        onChange={(e) => setNewStageName(e.target.value)}
                        placeholder="e.g., Proposal Sent"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Color</Label>
                      <div className="flex flex-wrap gap-2">
                        {PRESET_COLORS.map((color) => (
                          <button
                            key={color}
                            type="button"
                            className={`w-8 h-8 rounded-full transition-transform ${
                              newStageColor === color
                                ? 'ring-2 ring-offset-2 ring-primary scale-110'
                                : ''
                            }`}
                            style={{ backgroundColor: color }}
                            onClick={() => setNewStageColor(color)}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button
                      variant="outline"
                      onClick={() => setIsAddDialogOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button onClick={handleAddStage}>Add Stage</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {stages?.map((stage) => (
                <div
                  key={stage._id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, stage._id)}
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, stage._id)}
                  className={`flex items-center gap-3 p-3 rounded-lg border bg-card transition-opacity ${
                    draggedStageId === stage._id ? 'opacity-50' : ''
                  }`}
                >
                  <GripVertical className="h-4 w-4 text-muted-foreground cursor-grab" />
                  <div
                    className="w-4 h-4 rounded-full flex-shrink-0"
                    style={{ backgroundColor: stage.color }}
                  />
                  <span className="flex-1 font-medium">{stage.name}</span>
                  {stage.isDefault && (
                    <span className="text-xs text-muted-foreground">Default</span>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setEditingStage({
                        id: stage._id,
                        name: stage.name,
                        color: stage.color,
                      })
                    }
                  >
                    Edit
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon">
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete Stage</AlertDialogTitle>
                        <AlertDialogDescription>
                          Are you sure you want to delete "{stage.name}"? You can
                          only delete stages that have no leads.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => handleDeleteStage(stage._id)}
                        >
                          Delete
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Edit Stage Dialog */}
        <Dialog
          open={!!editingStage}
          onOpenChange={(open) => !open && setEditingStage(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Stage</DialogTitle>
              <DialogDescription>
                Update the stage name and color.
              </DialogDescription>
            </DialogHeader>
            {editingStage && (
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-name">Stage Name</Label>
                  <Input
                    id="edit-name"
                    value={editingStage.name}
                    onChange={(e) =>
                      setEditingStage({ ...editingStage, name: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Color</Label>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        className={`w-8 h-8 rounded-full transition-transform ${
                          editingStage.color === color
                            ? 'ring-2 ring-offset-2 ring-primary scale-110'
                            : ''
                        }`}
                        style={{ backgroundColor: color }}
                        onClick={() =>
                          setEditingStage({ ...editingStage, color })
                        }
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditingStage(null)}>
                Cancel
              </Button>
              <Button onClick={handleUpdateStage}>Save Changes</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
