import { useId, useRef, useState } from 'react'
import { Check, Search, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  categoryIcon,
  collections,
  recentIcons,
  searchIcons,
  suggestions
} from '@/lib/categoryIcons'
import { cn } from '@/lib/utils'

type Appearance = { color: string; icon?: string }
type Props = Appearance & { name: string; onApply: (value: Appearance) => Promise<void> | void }
export function CategoryAppearance(props: Props) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const { Icon } = categoryIcon(props)
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        title="Change icon and color"
        aria-label={'Change icon and color for ' + (props.name || 'new category')}
        className="grid size-8 shrink-0 place-items-center rounded-xl hover:ring-2 hover:ring-ring/40"
        style={{
          backgroundColor: 'color-mix(in srgb, ' + props.color + ' 16%, transparent)',
          color: 'color-mix(in srgb, ' + props.color + ' 65%, hsl(var(--foreground)))'
        }}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          const el = panel.current!
          el.style.left = Math.max(12, Math.min(rect.right + 10, window.innerWidth - 396)) + 'px'
          el.style.top = Math.max(12, Math.min(rect.top - 40, window.innerHeight - 548)) + 'px'
        }}
      >
        <Icon className="size-[18px]" />
      </button>
      <div
        popover="auto"
        id={id}
        ref={panel}
        role="dialog"
        aria-label="Category appearance"
        onToggle={(event) => setOpen(event.currentTarget.matches(':popover-open'))}
        className="fixed inset-auto m-0 w-96 max-w-[calc(100vw-24px)] rounded-2xl border bg-popover text-popover-foreground shadow-2xl"
      >
        {open && <Picker {...props} close={() => panel.current?.hidePopover()} />}
      </div>
    </>
  )
}

function Picker({ name, color, icon, onApply, close }: Props & { close: () => void }) {
  const [draft, setDraft] = useState<Appearance>({ color, icon })
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [recent] = useState(recentIcons)
  const selected = categoryIcon({ name, ...draft })
  const matches = suggestions(name)
  const related = collections.find((section) => section.icons.includes(matches[0]))?.icons ?? []
  const recommended = [...new Set([...matches, ...related])].slice(0, 8)
  const results = query.trim() ? searchIcons(query) : []
  const sections = query.trim()
    ? [{ title: 'Search results', icons: results }]
    : [
        { title: 'Suggested', icons: recommended.length ? recommended : [categoryIcon({ name })] },
        { title: 'Recently used', icons: recent },
        ...collections
      ]
  async function apply() {
    setSaving(true)
    try {
      await onApply(draft)
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save appearance.')
      setSaving(false)
    }
  }
  return (
    <div className="flex h-[min(536px,calc(100vh-26px))] flex-col text-sm">
      <div className="space-y-3 border-b p-4">
        <div className="flex items-center gap-3">
          <span
            className="grid size-11 shrink-0 place-items-center rounded-2xl"
            style={{
              backgroundColor: draft.color + '22',
              color: 'color-mix(in srgb, ' + draft.color + ' 70%, hsl(var(--foreground)))'
            }}
          >
            <selected.Icon className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{name || 'New category'}</p>
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {draft.icon ? 'Manual' : 'Automatic'} · {selected.label}
            </p>
          </div>
          <button
            type="button"
            className="text-xs font-medium text-accent-foreground hover:underline disabled:opacity-50"
            disabled={!draft.icon}
            onClick={() => setDraft({ ...draft, icon: undefined })}
          >
            <Sparkles className="mr-1 inline size-3.5" />
            Reset to automatic
          </button>
        </div>
        <div className="flex items-center justify-between">
          {[
            '#10b981',
            '#06b6d4',
            '#3b82f6',
            '#8b5cf6',
            '#d946ef',
            '#f43f5e',
            '#f97316',
            '#eab308',
            '#64748b'
          ].map((value) => (
            <button
              type="button"
              key={value}
              aria-label={'Color ' + value}
              aria-pressed={draft.color.toLowerCase() === value}
              className="grid size-6 place-items-center rounded-full hover:scale-110"
              style={{ backgroundColor: value }}
              onClick={() => setDraft({ ...draft, color: value })}
            >
              {draft.color.toLowerCase() === value && (
                <Check className="size-4 text-white drop-shadow" />
              )}
            </button>
          ))}
          <label
            title="Custom color"
            className="relative grid size-7 place-items-center rounded-full border"
          >
            <span className="size-5 rounded-full" style={{ backgroundColor: draft.color }} />
            <input
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              type="color"
              aria-label="Custom color"
              value={draft.color}
              onChange={(e) => setDraft({ ...draft, color: e.target.value })}
            />
          </label>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search icons"
            placeholder="Search icons or try “petrol”"
            className="pl-9"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault()
            }}
          />
        </div>
      </div>
      <div key={query} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
        {query.trim() && !results.length && (
          <p className="text-muted-foreground">No matching icons. Try a different word.</p>
        )}
        {sections
          .filter((section) => section.icons.length)
          .map((section) => (
            <section key={section.title}>
              <h4 className="mb-2 text-xs font-medium text-muted-foreground">{section.title}</h4>
              <div className="grid grid-cols-8 gap-1">
                {section.icons.map(({ id, Icon, label }) => (
                  <button
                    key={id}
                    type="button"
                    title={label}
                    aria-label={label}
                    aria-pressed={draft.icon === id}
                    onClick={() => setDraft({ ...draft, icon: id })}
                    className={cn(
                      'grid aspect-square place-items-center rounded-xl hover:bg-muted',
                      selected.id === id &&
                        'bg-accent ring-1 ring-inset ring-ring text-accent-foreground'
                    )}
                  >
                    <Icon className="size-5" strokeWidth={1.75} />
                  </button>
                ))}
              </div>
            </section>
          ))}
      </div>
      {error && (
        <p role="alert" className="px-4 text-xs text-rose-600">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 border-t p-3">
        <Button type="button" variant="ghost" size="sm" onClick={close}>
          Cancel
        </Button>
        <Button type="button" size="sm" disabled={saving} onClick={() => void apply()}>
          Apply
        </Button>
      </div>
    </div>
  )
}
