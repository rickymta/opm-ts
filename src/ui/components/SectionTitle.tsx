import type { ElementType, ReactElement, ReactNode } from 'react';
import './SectionTitle.css';

export function SectionTitle({ children, as = 'h3', className }: { children: ReactNode; as?: ElementType; className?: string }): ReactElement {
  const Tag = as;
  return <Tag className={`sectitle${className ? ` ${className}` : ''}`}>{children}</Tag>;
}
