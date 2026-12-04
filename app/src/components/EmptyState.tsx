import type { LucideIcon } from 'lucide-react'

export function EmptyState({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text?: string }) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon size={36} aria-hidden />
      </span>
      <h2>{title}</h2>
      {text && <p>{text}</p>}
    </div>
  )
}
