# Data model: simulated cluster

- **Node**: `id`, `kind` (internet, lb, ingress, service, workload, pod), `ns` (namespace index or none), `pos` (x, y, z), `size`.
  - Colors per kind come from the app: internet #00D4FF, lb #F472B6, ingress #A78BFA, service #38BDF8, workload #FB923C, pod #5BFFB0.
- **Line**: `from`, `to`, `color`, `active` (bright or dim).
- **Namespace**: `name` (shop, auth, search, data, payments, media, monitoring, mail) and `anchor` (where its name sits, outside the ring).
- **Lit path**: the ordered lines Internet → lb → ingress → payments service → payments-api workload → its Pods.
- **Failing Pod**: one Pod of payments-api.
  - State timeline over its moment: running → failing (red, larger, blinking) → recovered (green, pulse).
  - Card data while failing: payments-api-7f9c4, Restarts 7, Node worker-3. After recovery: Running, Restarts 8.
- **Moment**: `range` (start and end of scroll progress), `card` (none, traffic or pod), `orbit` (camera angle), `offset` (screen shift).

The layout is generated from a fixed seed, so every visit and the fallback stills show the same galaxy.
