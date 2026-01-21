import { useState } from 'react'
import { useQuery, useMutation } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { Id } from '../../convex/_generated/dataModel'
import { Share2, X, UserPlus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'

type EntityType = 'contact' | 'organization'

interface ShareDialogProps {
  entityType: EntityType
  entityId: string
  entityName: string
  trigger?: React.ReactNode
}

export function ShareDialog({
  entityType,
  entityId,
  entityName,
  trigger,
}: ShareDialogProps) {
  const [open, setOpen] = useState(false)
  const [selectedUserId, setSelectedUserId] = useState<string>('')

  const users = useQuery(api.users.listActiveUsers)

  const contactShares = useQuery(
    api.sharing.getContactShares,
    entityType === 'contact' ? { contactId: entityId as Id<'contacts'> } : 'skip'
  )
  const orgShares = useQuery(
    api.sharing.getOrganizationShares,
    entityType === 'organization'
      ? { organizationId: entityId as Id<'organizations'> }
      : 'skip'
  )

  const shareContact = useMutation(api.sharing.shareContact)
  const unshareContact = useMutation(api.sharing.unshareContact)
  const shareOrganization = useMutation(api.sharing.shareOrganization)
  const unshareOrganization = useMutation(api.sharing.unshareOrganization)

  const shares = entityType === 'contact' ? contactShares : orgShares
  const sharedUserIds = new Set(shares?.map((s) => s.sharedWithUserId) || [])

  const availableUsers = users?.filter((u) => !sharedUserIds.has(u._id)) || []

  const handleShare = async () => {
    if (!selectedUserId) return

    if (entityType === 'contact') {
      await shareContact({
        contactId: entityId as Id<'contacts'>,
        sharedWithUserId: selectedUserId as Id<'users'>,
      })
    } else {
      await shareOrganization({
        organizationId: entityId as Id<'organizations'>,
        sharedWithUserId: selectedUserId as Id<'users'>,
      })
    }
    setSelectedUserId('')
  }

  const handleUnshare = async (userId: string) => {
    if (entityType === 'contact') {
      await unshareContact({
        contactId: entityId as Id<'contacts'>,
        sharedWithUserId: userId as Id<'users'>,
      })
    } else {
      await unshareOrganization({
        organizationId: entityId as Id<'organizations'>,
        sharedWithUserId: userId as Id<'users'>,
      })
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm">
            <Share2 className="mr-2 h-4 w-4" />
            Share
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share {entityType === 'contact' ? 'Contact' : 'Organization'}</DialogTitle>
          <DialogDescription>
            Share "{entityName}" with team members. They'll be able to view this{' '}
            {entityType} even though it's private.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Add User */}
          <div className="flex gap-2">
            <Select value={selectedUserId} onValueChange={setSelectedUserId}>
              <SelectTrigger className="flex-1">
                <SelectValue placeholder="Select a team member" />
              </SelectTrigger>
              <SelectContent>
                {availableUsers.length === 0 ? (
                  <div className="p-2 text-sm text-muted-foreground">
                    No more users to add
                  </div>
                ) : (
                  availableUsers.map((user) => (
                    <SelectItem key={user._id} value={user._id}>
                      <div className="flex items-center gap-2">
                        <Avatar className="h-6 w-6">
                          <AvatarImage src={user.imageUrl} />
                          <AvatarFallback className="text-xs">
                            {user.firstName?.[0]}
                            {user.lastName?.[0]}
                          </AvatarFallback>
                        </Avatar>
                        <span>
                          {user.firstName} {user.lastName}
                        </span>
                      </div>
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            <Button onClick={handleShare} disabled={!selectedUserId}>
              <UserPlus className="mr-2 h-4 w-4" />
              Add
            </Button>
          </div>

          {/* Shared With List */}
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Shared with</h4>
            {shares && shares.length > 0 ? (
              <div className="space-y-2">
                {shares.map((share) => (
                  <div
                    key={share._id}
                    className="flex items-center justify-between p-2 rounded-lg border"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={share.sharedWithUser?.imageUrl} />
                        <AvatarFallback>
                          {share.sharedWithUser?.firstName?.[0]}
                          {share.sharedWithUser?.lastName?.[0]}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-sm font-medium">
                          {share.sharedWithUser?.firstName}{' '}
                          {share.sharedWithUser?.lastName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {share.sharedWithUser?.email}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleUnshare(share.sharedWithUserId)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground py-4 text-center">
                Not shared with anyone yet
              </p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
