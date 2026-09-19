# Source art

What the overlay ships is in `extension/icons/`. This is what those were made
from, kept outside `extension/` on purpose: `npm run package` builds the zip
from that folder alone, so anything in here costs a reviewer nothing to
download.

- **`empty.source.svg`** — the export the panel's empty-list illustration came
  from. `extension/icons/ui/empty.svg` is the same drawing with its
  coordinates rounded (`86.9403` → `86.94`), which is 1.3 KB smaller and is
  what actually ships. Same eleven paths, same first path, same picture.
