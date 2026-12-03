<script setup>
// The status line while the view waits for a walking click: the point to link to (Link: click one), or where a new
// walking point, spot or place goes.
import { useEditor } from "@cat-engine/editor-api";
const ed = useEditor();
</script>

<template>
  <template v-if="ed.linking">Click the walking point (or place) to link {{ ed.linking }} to · <kbd>Esc</kbd> stops</template>
  <template v-else-if="ed.placing === 'spot'">Click where the spot goes{{ ed.placeInto ? ` (they come from ${ed.placeInto})` : "" }} · <kbd>Esc</kbd> stops</template>
  <template v-else-if="ed.placing === 'place'">Click where the place goes (on the floor or on something) · <kbd>Esc</kbd> stops</template>
  <template v-else-if="ed.placing === 'node'">Click where the walking point goes{{ ed.placeInto ? ` (linked to ${ed.placeInto})` : "" }} · <kbd>Esc</kbd> stops</template>
</template>
