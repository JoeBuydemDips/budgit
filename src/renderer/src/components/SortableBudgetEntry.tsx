import type { ReactNode } from 'react'
import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import { cn } from '@/lib/utils'

export function BudgetDragHandle({
  label,
  attributes,
  listeners,
  activatorRef
}: {
  label: string
  attributes: DraggableAttributes
  listeners: DraggableSyntheticListeners
  activatorRef: (node: HTMLElement | null) => void
}) {
  return (
    <button
      type="button"
      ref={activatorRef}
      {...attributes}
      {...listeners}
      aria-label={label}
      title={label}
      className="flex size-7 shrink-0 touch-none cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing"
    >
      <GripVertical aria-hidden="true" className="size-4" />
    </button>
  )
}

export function SortableBudgetEntry({
  id,
  label,
  children
}: {
  id: string
  label: string
  children: (handle: ReactNode) => ReactNode
}) {
  const {
    attributes,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'min-w-0',
        isDragging && 'relative z-20 rounded-xl bg-card shadow-lg ring-1 ring-primary/30'
      )}
    >
      {children(
        <BudgetDragHandle
          label={label}
          attributes={attributes}
          listeners={listeners}
          activatorRef={setActivatorNodeRef}
        />
      )}
    </div>
  )
}
