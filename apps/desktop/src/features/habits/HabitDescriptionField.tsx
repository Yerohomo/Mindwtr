import { useRef, useState, type KeyboardEvent } from 'react';
import {
    applyMarkdownKeyboardShortcut,
    applyMarkdownToolbarAction,
    continueMarkdownOnEnter,
    isMarkdownEditorAssistEnabled,
    resolveAutoTextDirection,
    tFallback,
    useTaskStore,
    type MarkdownSelection,
    type MarkdownToolbarActionId,
    type MarkdownToolbarResult,
} from '@mindwtr/core';
import { Markdown } from '../../components/Markdown';
import { MarkdownFormatToolbar } from '../../components/MarkdownFormatToolbar';
import { useLanguage } from '../../contexts/language-context';
import { isImeComposing } from '../../lib/ime';
import { cn } from '../../lib/utils';

type UndoEntry = { value: string; selection: MarkdownSelection };

const MAX_UNDO = 100;

export function HabitDescriptionField({
    value,
    onChange,
    placeholder,
    labelledBy,
}: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    labelledBy: string;
}) {
    const { t, language } = useLanguage();
    const markdownEditorAssist = useTaskStore((state) => isMarkdownEditorAssistEnabled(state.settings));
    const [preview, setPreview] = useState(false);
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const valueRef = useRef(value);
    valueRef.current = value;
    const selectionRef = useRef<MarkdownSelection>({ start: value.length, end: value.length });
    const undoRef = useRef<UndoEntry[]>([]);
    const [undoDepth, setUndoDepth] = useState(0);
    const direction = resolveAutoTextDirection(value, language);

    const pushUndo = (entryValue: string, selection: MarkdownSelection) => {
        const previous = undoRef.current[undoRef.current.length - 1];
        if (previous && previous.value === entryValue
            && previous.selection.start === selection.start && previous.selection.end === selection.end) {
            return;
        }
        undoRef.current = [...undoRef.current, { value: entryValue, selection }].slice(-MAX_UNDO);
        setUndoDepth(undoRef.current.length);
    };

    const applyValue = (next: string, options?: { nextSelection?: MarkdownSelection; baseSelection?: MarkdownSelection; recordUndo?: boolean }) => {
        if ((options?.recordUndo ?? true) && next !== valueRef.current) {
            pushUndo(valueRef.current, options?.baseSelection ?? selectionRef.current);
        }
        valueRef.current = next;
        if (options?.nextSelection) selectionRef.current = options.nextSelection;
        onChange(next);
    };

    const handleUndo = (): MarkdownSelection | undefined => {
        const previous = undoRef.current[undoRef.current.length - 1];
        if (!previous) return undefined;
        undoRef.current = undoRef.current.slice(0, -1);
        setUndoDepth(undoRef.current.length);
        applyValue(previous.value, { nextSelection: previous.selection, recordUndo: false });
        return previous.selection;
    };

    const handleApplyAction = (actionId: MarkdownToolbarActionId, selection: MarkdownSelection): MarkdownToolbarResult => {
        const next = applyMarkdownToolbarAction(valueRef.current, selection, actionId);
        applyValue(next.value, { baseSelection: selection, nextSelection: next.selection });
        return next;
    };

    const readSelection = (textarea: HTMLTextAreaElement): MarkdownSelection => ({
        start: textarea.selectionStart ?? textarea.value.length,
        end: textarea.selectionEnd ?? textarea.value.length,
    });

    const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
        if (isImeComposing(event)) return;
        if ((event.metaKey || event.ctrlKey) && !event.altKey) {
            if (event.key.toLowerCase() !== 'z' || undoRef.current.length === 0) return;
            event.preventDefault();
            handleUndo();
            return;
        }
        const isTab = event.key === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey;
        if (!isTab && (event.key !== 'Enter' || event.shiftKey || event.altKey)) return;
        const textarea = event.currentTarget;
        const selection = readSelection(textarea);
        const next = isTab
            ? applyMarkdownKeyboardShortcut(textarea.value, selection, { key: 'Tab', shiftKey: event.shiftKey })
            : continueMarkdownOnEnter(textarea.value, selection, { assist: markdownEditorAssist });
        if (!next) return;
        event.preventDefault();
        applyValue(next.value, { baseSelection: selection, nextSelection: next.selection });
        requestAnimationFrame(() => {
            textarea.focus();
            textarea.setSelectionRange(next.selection.start, next.selection.end);
        });
    };

    const previewLabel = tFallback(t, 'markdown.preview', 'Preview');
    const editLabel = tFallback(t, 'markdown.edit', 'Edit');

    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={() => setPreview((current) => !current)}
                    aria-pressed={preview}
                    className="h-7 rounded-md border border-border bg-background px-2.5 text-xs text-muted-foreground transition-colors hover:bg-muted/40"
                >
                    {preview ? editLabel : previewLabel}
                </button>
                {!preview && (
                    <MarkdownFormatToolbar
                        textareaRef={textareaRef}
                        t={t}
                        canUndo={undoDepth > 0}
                        onUndo={handleUndo}
                        onApplyAction={handleApplyAction}
                    />
                )}
            </div>
            {preview ? (
                <div
                    className={cn('min-h-[5rem] rounded-md border border-border px-3 py-2 text-sm', direction === 'rtl' && 'text-right')}
                    dir={direction}
                    aria-labelledby={labelledBy}
                >
                    {value.trim()
                        ? <Markdown markdown={value} />
                        : <p className="text-muted-foreground">{placeholder}</p>}
                </div>
            ) : (
                <textarea
                    ref={textareaRef}
                    aria-labelledby={labelledBy}
                    value={value}
                    placeholder={placeholder}
                    dir={direction}
                    rows={4}
                    onChange={(event) => {
                        applyValue(event.target.value);
                        selectionRef.current = readSelection(event.currentTarget);
                    }}
                    onSelect={(event) => {
                        selectionRef.current = readSelection(event.currentTarget);
                    }}
                    onKeyDown={handleKeyDown}
                    className={cn(
                        'w-full resize-y rounded-md border border-border bg-background px-2.5 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40',
                        direction === 'rtl' && 'text-right',
                    )}
                />
            )}
        </div>
    );
}
