import type { CSSProperties, ReactNode } from 'react';
import {
    closestCenter,
    DndContext,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    type DragEndEvent,
} from '@dnd-kit/core';
import {
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { cn } from '../../lib/utils';
import { moveItem } from './habits-logic';

// Vertical drag-and-drop list with grip handles, the same pattern as the
// checklist and Focus rows elsewhere in the app.
export function SortableList<T>({
    items,
    getId,
    onReorder,
    children,
}: {
    items: readonly T[];
    getId: (item: T) => string;
    onReorder: (next: T[]) => void;
    children: ReactNode;
}) {
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    );
    const ids = items.map(getId);
    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;
        const from = ids.indexOf(String(active.id));
        const to = ids.indexOf(String(over.id));
        if (from < 0 || to < 0) return;
        onReorder(moveItem(items, from, to));
    };
    return (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={ids} strategy={verticalListSortingStrategy}>
                {children}
            </SortableContext>
        </DndContext>
    );
}

export function SortableItem({
    id,
    dragLabel,
    as = 'div',
    className,
    style,
    children,
}: {
    id: string;
    dragLabel: string;
    as?: 'div' | 'li';
    className?: string;
    style?: CSSProperties;
    children: (handle: ReactNode) => ReactNode;
}) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
    const sortableStyle: CSSProperties = {
        ...style,
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : 1,
        position: 'relative',
        zIndex: isDragging ? 10 : undefined,
    };
    const handle = (
        <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={dragLabel}
            title={dragLabel}
            onClick={(event) => event.stopPropagation()}
            className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-transparent',
                'text-muted-foreground/80 transition-colors hover:border-border/70 hover:bg-muted/70 hover:text-foreground',
                'cursor-grab touch-none focus:outline-none focus:ring-2 focus:ring-primary/30 active:cursor-grabbing',
            )}
        >
            <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
    );
    if (as === 'li') {
        return <li ref={setNodeRef} style={sortableStyle} className={className}>{children(handle)}</li>;
    }
    return <div ref={setNodeRef} style={sortableStyle} className={className}>{children(handle)}</div>;
}
