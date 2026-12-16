interface PageHeaderProps {
  title: string
  subtitle?: string
  icon?: string
  logo?: boolean
}

// Cabeçalho das telas internas. A cor vem de --modulo-accent, definida pelo
// ModuloShell de cada módulo (cai no dourado da igreja fora de um módulo).
export default function PageHeader({ title, subtitle, icon, logo }: PageHeaderProps) {
  return (
    <div
      className="rounded-2xl px-5 py-4 mb-6 flex items-center gap-4 bg-white"
      style={{
        border: '1px solid #e8eaf2',
        boxShadow: '0 1px 2px rgba(16,24,40,0.04), 0 8px 24px -12px rgba(31,31,77,0.12)',
      }}
    >
      {logo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/ibtm-logo.png" alt="IBTM" style={{ height: 44, width: 'auto', objectFit: 'contain' }} />
      )}
      {!logo && icon && (
        <span
          className="flex items-center justify-center shrink-0 text-2xl leading-none"
          style={{
            width: 48, height: 48, borderRadius: 14,
            background: 'color-mix(in srgb, var(--modulo-accent, #C5A059) 16%, white)',
            border: '1px solid color-mix(in srgb, var(--modulo-accent, #C5A059) 35%, white)',
          }}
        >
          {icon}
        </span>
      )}
      <div className="min-w-0">
        <h1 style={{ color: '#1F1F4D', letterSpacing: '-0.01em' }} className="text-xl md:text-2xl font-bold leading-tight">
          {title}
        </h1>
        {subtitle && (
          <p style={{ color: '#6b7280' }} className="text-sm mt-0.5">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  )
}
