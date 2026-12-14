import { useMount } from '../useMount'
import { mountStarField, type StarFieldOnly } from './star-field.mount'
import './star-field.css'

// With `footer`, the stars draw only while that element is on screen (pages that draw their own sky).
export default function StarField({ footer }: { footer?: StarFieldOnly } = {}) {
  return <div className="home-stars" aria-hidden="true" ref={useMount(mountStarField, footer ?? null)} />
}
